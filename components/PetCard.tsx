import React from 'react';
import { Pet } from '../types';

interface PetCardProps {
  pet: Pet;
  isActive: boolean;
  onClick: () => void;
  onDelete: (e: React.MouseEvent) => void;
}

export const PetCard: React.FC<PetCardProps> = ({ pet, isActive, onClick, onDelete }) => {
  const initials = pet.name.slice(0, 2).toUpperCase();
  
  // Background color based on species for visual distinctness
  const avatarBg = pet.species === 'Dog' ? 'bg-indigo-100 text-indigo-600' 
                 : pet.species === 'Cat' ? 'bg-orange-100 text-orange-600' 
                 : 'bg-teal-100 text-teal-600';

  return (
    <div 
      onClick={onClick}
      className={`relative flex items-center p-4 rounded-xl border-2 cursor-pointer transition-all ${isActive ? 'border-teal-500 bg-teal-50/50 shadow-md' : 'border-gray-100 bg-white hover:border-teal-200 shadow-sm'}`}
    >
      <div className={`flex-shrink-0 h-12 w-12 rounded-full ${avatarBg} flex items-center justify-center font-bold text-lg mr-4`}>
        {initials}
      </div>
      <div className="flex-grow">
        <h3 className="font-bold text-gray-900">{pet.name}</h3>
        <p className="text-sm text-gray-500">{pet.species} • {pet.allergens.length} allergens</p>
      </div>
      <div className="flex items-center space-x-2">
        {isActive && <span className="text-teal-600 text-sm font-medium px-2">Active</span>}
        <button 
          onClick={onDelete}
          className="p-2 text-gray-400 hover:text-red-500 transition-colors rounded-full hover:bg-red-50"
          title="Delete Pet"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
        </button>
      </div>
    </div>
  );
};