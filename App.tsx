import React, { useState, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Pet, ScanResult, AppView, Species } from './types';
import { COMMON_ALLERGENS, SPECIES_OPTIONS } from './constants';
import { analyzeIngredients, getHighlightedSegments } from './utils/allergyLogic';
import { extractIngredientsFromImage, fileToGenerativePart } from './services/geminiService';
import { Button } from './components/Button';
import { Input } from './components/Input';
import { PetCard } from './components/PetCard';
import { Disclaimer } from './components/Disclaimer';

const App: React.FC = () => {
  // --- State ---
  const [view, setView] = useState<AppView>(AppView.HOME);
  const [pets, setPets] = useState<Pet[]>([]);
  const [activePetId, setActivePetId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New Pet Form State
  const [newPetName, setNewPetName] = useState('');
  const [newPetSpecies, setNewPetSpecies] = useState<Species>('Dog');
  const [newPetAllergens, setNewPetAllergens] = useState<string[]>([]);
  const [customAllergen, setCustomAllergen] = useState('');

  // Scan State
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Camera State
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // --- Persistence ---
  useEffect(() => {
    const savedPets = localStorage.getItem('pets');
    if (savedPets) {
      const parsed = JSON.parse(savedPets);
      setPets(parsed);
      if (parsed.length > 0) {
        // Default to first pet if none active
        const lastActive = localStorage.getItem('activePetId');
        if (lastActive && parsed.find((p: Pet) => p.id === lastActive)) {
          setActivePetId(lastActive);
        } else {
          setActivePetId(parsed[0].id);
        }
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('pets', JSON.stringify(pets));
  }, [pets]);

  useEffect(() => {
    if (activePetId) localStorage.setItem('activePetId', activePetId);
  }, [activePetId]);

  // --- Camera Lifecycle ---
  useEffect(() => {
    if (isCameraOpen) {
      startCamera();
    } else {
      cleanupCamera();
    }
    return () => cleanupCamera();
  }, [isCameraOpen]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } 
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Camera Error:", err);
      setError("Unable to access camera. Please allow camera permissions.");
      setIsCameraOpen(false);
    }
  };

  const cleanupCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  };

  // --- Handlers ---

  const handleAddPet = () => {
    if (!newPetName.trim()) {
      setError("Pet name is required");
      return;
    }
    if (newPetAllergens.length === 0 && !customAllergen.trim()) {
      setError("Please add at least one allergen");
      return;
    }

    // Add any pending custom allergen
    let finalAllergens = [...newPetAllergens];
    if (customAllergen.trim()) {
      finalAllergens.push(customAllergen.trim());
    }

    const newPet: Pet = {
      id: uuidv4(),
      name: newPetName,
      species: newPetSpecies,
      allergens: finalAllergens,
    };

    const updatedPets = [...pets, newPet];
    setPets(updatedPets);
    setActivePetId(newPet.id);
    
    // Reset form
    setNewPetName('');
    setNewPetSpecies('Dog');
    setNewPetAllergens([]);
    setCustomAllergen('');
    setError(null);
    
    setView(AppView.HOME);
  };

  const handleDeletePet = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this pet profile?")) {
      const updated = pets.filter(p => p.id !== id);
      setPets(updated);
      if (activePetId === id) {
        setActivePetId(updated.length > 0 ? updated[0].id : null);
      }
    }
  };

  const toggleAllergen = (allergen: string) => {
    setNewPetAllergens(prev => 
      prev.includes(allergen) 
        ? prev.filter(a => a !== allergen)
        : [...prev, allergen]
    );
  };

  // Core analysis logic used by both file upload and camera
  const performScan = async (base64Data: string, mimeType: string, displayImageUrl: string) => {
    setLoading(true);
    setError(null);
    setIsCameraOpen(false); // Ensure camera is closed
    
    try {
      // OCR via Gemini
      const text = await extractIngredientsFromImage(base64Data, mimeType);
      
      if (text === 'NO_INGREDIENTS_FOUND' || !text) {
        setError("Could not detect an ingredients list in this image. Please try a clearer photo.");
        setLoading(false);
        return;
      }

      const activePet = pets.find(p => p.id === activePetId);
      if (!activePet) throw new Error("No active pet selected");

      const { matches } = analyzeIngredients(text, activePet.allergens);

      const result: ScanResult = {
        id: uuidv4(),
        petId: activePet.id,
        rawIngredientsText: text,
        detectedAllergens: matches,
        timestamp: Date.now(),
        imageUrl: displayImageUrl
      };

      setScanResult(result);
      setView(AppView.RESULTS);

    } catch (err) {
      console.error(err);
      setError("Failed to scan image. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const base64 = await fileToGenerativePart(file);
      const displayUrl = `data:${file.type};base64,${base64}`;
      setPreviewImage(displayUrl);
      await performScan(base64, file.type, displayUrl);
    } catch (err) {
      console.error(err);
      setError("Failed to process image file.");
    }
  };

  const handleCameraCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        const base64Data = dataUrl.split(',')[1];
        setPreviewImage(dataUrl);
        performScan(base64Data, 'image/jpeg', dataUrl);
      }
    }
  };

  // --- Render Views ---

  const renderHome = () => (
    <div className="space-y-6 pb-24">
      <div className="flex justify-center pt-6 pb-2">
        <img src="./logo.webp" alt="PetAllergyScan Logo" className="w-56 h-auto object-contain" />
      </div>

      <header className="flex items-center justify-between px-2">
        <h1 className="text-2xl font-bold text-teal-900">My Pets</h1>
        <Button 
          variant="secondary" 
          onClick={() => setView(AppView.ADD_PET)}
          className="!px-3 !py-2 text-sm"
        >
          + Add Pet
        </Button>
      </header>

      {pets.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl border-2 border-dashed border-gray-200">
          <div className="mx-auto h-12 w-12 text-gray-300 mb-4">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900">No pets yet</h3>
          <p className="mt-1 text-gray-500">Add a pet profile to start scanning.</p>
          <Button className="mt-4" onClick={() => setView(AppView.ADD_PET)}>
            Create First Pet
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {pets.map(pet => (
            <PetCard 
              key={pet.id}
              pet={pet}
              isActive={activePetId === pet.id}
              onClick={() => setActivePetId(pet.id)}
              onDelete={(e) => handleDeletePet(e, pet.id)}
            />
          ))}
        </div>
      )}

      {pets.length > 0 && (
        <div className="fixed bottom-6 left-0 right-0 px-4">
           <Button 
            fullWidth 
            onClick={() => setView(AppView.SCAN)}
            className="shadow-lg shadow-teal-200/50"
            disabled={!activePetId}
            icon={<svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
          >
            Scan Label
          </Button>
        </div>
      )}
    </div>
  );

  const renderAddPet = () => (
    <div className="space-y-6">
      <header className="flex items-center space-x-4">
        <button onClick={() => setView(AppView.HOME)} className="text-gray-500 hover:text-gray-700">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
        </button>
        <h1 className="text-xl font-bold">Add New Pet</h1>
      </header>

      <div className="space-y-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
        <Input 
          label="Pet Name" 
          placeholder="e.g., Bella" 
          value={newPetName}
          onChange={e => setNewPetName(e.target.value)}
        />
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Species</label>
          <div className="flex space-x-2">
            {SPECIES_OPTIONS.map(species => (
              <button
                key={species}
                onClick={() => setNewPetSpecies(species)}
                className={`flex-1 py-2 px-3 rounded-lg border text-sm font-medium transition-all ${
                  newPetSpecies === species 
                    ? 'bg-teal-50 border-teal-500 text-teal-700' 
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                {species}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Common Allergens</label>
          <div className="flex flex-wrap gap-2">
            {COMMON_ALLERGENS.map(allergen => (
              <button
                key={allergen}
                onClick={() => toggleAllergen(allergen)}
                className={`px-3 py-1.5 rounded-full text-sm border transition-all ${
                  newPetAllergens.includes(allergen)
                    ? 'bg-teal-100 border-teal-200 text-teal-800 font-medium'
                    : 'bg-white border-gray-200 text-gray-600 hover:border-teal-300'
                }`}
              >
                {allergen}
              </button>
            ))}
          </div>
        </div>

        <Input 
          label="Custom Allergen"
          placeholder="e.g. Sweet Potato"
          value={customAllergen}
          onChange={e => setCustomAllergen(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && customAllergen.trim()) {
              if (!newPetAllergens.includes(customAllergen.trim())) {
                setNewPetAllergens([...newPetAllergens, customAllergen.trim()]);
                setCustomAllergen('');
              }
            }
          }}
        />
        <div className="flex flex-wrap gap-2">
            {newPetAllergens.filter(a => !COMMON_ALLERGENS.includes(a)).map(allergen => (
               <span key={allergen} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                 {allergen}
                 <button 
                  type="button"
                  onClick={() => toggleAllergen(allergen)}
                  className="ml-1.5 inline-flex text-purple-400 hover:text-purple-600"
                 >
                   &times;
                 </button>
               </span>
            ))}
        </div>
        
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </div>

      <Button fullWidth onClick={handleAddPet}>Save Profile</Button>
    </div>
  );

  const renderScan = () => {
    const activePet = pets.find(p => p.id === activePetId);

    if (loading) {
      return (
        <div className="h-full flex flex-col items-center justify-center space-y-6">
            <div className="flex flex-col items-center animate-pulse">
              <div className="w-20 h-20 bg-teal-100 rounded-full flex items-center justify-center mb-4">
                <svg className="w-10 h-10 text-teal-600 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              </div>
              <p className="text-gray-600 font-medium">Analyzing label...</p>
              <p className="text-gray-400 text-sm">This may take a few seconds</p>
            </div>
        </div>
      );
    }

    if (isCameraOpen) {
      return (
        <div className="fixed inset-0 bg-black z-50 flex flex-col">
          <div className="relative flex-grow bg-black">
             <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                muted
                className="absolute inset-0 w-full h-full object-cover"
             />
             {/* Camera Guidelines Overlay */}
             <div className="absolute inset-0 border-2 border-white/30 m-8 rounded-2xl pointer-events-none">
               <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-xl"></div>
               <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-xl"></div>
               <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-xl"></div>
               <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-xl"></div>
             </div>
          </div>
          
          <div className="bg-black p-6 flex justify-between items-center">
            <button 
              onClick={() => setIsCameraOpen(false)}
              className="text-white p-4 rounded-full hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button 
              onClick={handleCameraCapture}
              className="w-20 h-20 bg-white rounded-full border-4 border-gray-300 hover:scale-105 transition-transform shadow-lg"
              aria-label="Capture Photo"
            ></button>
            <div className="w-16"></div> {/* Spacer for centering */}
          </div>
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col">
        <header className="flex items-center space-x-4 mb-6">
          <button onClick={() => setView(AppView.HOME)} className="text-gray-500 hover:text-gray-700">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </button>
          <h1 className="text-xl font-bold">Scan for {activePet?.name}</h1>
        </header>

        <div className="flex-grow flex flex-col items-center justify-center space-y-6">
          <div className="w-full max-w-sm bg-gray-100 border-2 border-dashed border-gray-300 rounded-2xl p-8 text-center">
              <svg className="mx-auto h-16 w-16 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              <p className="text-gray-600 mb-6">Take a clear photo of the ingredient list</p>
              
              <div className="space-y-3">
                <Button 
                  variant="primary" 
                  fullWidth 
                  onClick={() => setIsCameraOpen(true)}
                  icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>}
                >
                  Take Photo
                </Button>
                
                <label className="block w-full">
                  <span className="sr-only">Upload from Gallery</span>
                  <Button 
                    variant="secondary" 
                    fullWidth 
                    as="div" 
                    className="cursor-pointer" 
                    icon={<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>}
                  >
                    Upload from Gallery
                  </Button>
                  <input 
                    type="file" 
                    className="hidden" 
                    accept="image/*" 
                    onChange={handleImageUpload}
                  />
                </label>
              </div>
          </div>
          {error && <div className="p-4 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}
        </div>
        <Disclaimer />
      </div>
    );
  };

  const renderResults = () => {
    if (!scanResult) return null;
    
    const activePet = pets.find(p => p.id === scanResult.petId);
    const hasAllergens = scanResult.detectedAllergens.length > 0;
    
    const highlightedParts = getHighlightedSegments(scanResult.rawIngredientsText, scanResult.detectedAllergens);

    return (
      <div className="space-y-6 pb-12">
        <header className="flex items-center space-x-4">
          <button onClick={() => setView(AppView.SCAN)} className="text-gray-500 hover:text-gray-700">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </button>
          <h1 className="text-xl font-bold">Scan Results</h1>
        </header>

        {/* Status Card */}
        <div className={`rounded-xl p-6 text-center ${hasAllergens ? 'bg-red-50 border border-red-100' : 'bg-green-50 border border-green-100'}`}>
          <div className={`inline-flex items-center justify-center w-12 h-12 rounded-full mb-3 ${hasAllergens ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
             {hasAllergens ? (
               <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
             ) : (
               <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
             )}
          </div>
          <h2 className={`text-lg font-bold ${hasAllergens ? 'text-red-800' : 'text-green-800'}`}>
            {hasAllergens ? `${scanResult.detectedAllergens.length} Potential Allergens Found!` : 'No Allergens Detected'}
          </h2>
          <p className={`mt-1 text-sm ${hasAllergens ? 'text-red-600' : 'text-green-600'}`}>
            for {activePet?.name}
          </p>
        </div>

        {/* Detected List */}
        {hasAllergens && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 bg-red-50 border-b border-red-100">
              <h3 className="font-semibold text-red-800 text-sm uppercase tracking-wide">Detected Ingredients</h3>
            </div>
            <div className="p-4 flex flex-wrap gap-2">
              {scanResult.detectedAllergens.map(allergen => (
                <span key={allergen} className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm font-bold">
                  {allergen}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Full Text View */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
           <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
              <h3 className="font-semibold text-gray-700 text-sm uppercase tracking-wide">Full Ingredients List</h3>
            </div>
            <div className="p-4 text-gray-700 leading-relaxed text-sm">
              {highlightedParts.map((part, idx) => (
                <span key={idx} className={part.isMatch ? "bg-red-200 text-red-900 font-bold px-0.5 rounded" : ""}>
                  {part.text}
                </span>
              ))}
            </div>
        </div>

        {/* Original Image */}
        {scanResult.imageUrl && (
          <div className="rounded-xl overflow-hidden border border-gray-200">
            <img src={scanResult.imageUrl} alt="Scanned Label" className="w-full h-auto object-cover opacity-80 hover:opacity-100 transition-opacity" />
          </div>
        )}

        <div className="pt-4">
          <Button variant="primary" fullWidth onClick={() => setView(AppView.HOME)}>
            Back to Home
          </Button>
        </div>
        
        <Disclaimer />
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
      <div className="max-w-md mx-auto min-h-screen bg-white shadow-2xl overflow-hidden flex flex-col">
        {/* Content Area */}
        <main className="flex-grow p-4 overflow-y-auto relative">
          {view === AppView.HOME && renderHome()}
          {view === AppView.ADD_PET && renderAddPet()}
          {view === AppView.SCAN && renderScan()}
          {view === AppView.RESULTS && renderResults()}
        </main>
      </div>
    </div>
  );
};

export default App;