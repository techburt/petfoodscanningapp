/**
 * Normalizes text for comparison (lowercase, remove special chars).
 */
const normalize = (text: string): string => {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, '');
};

/**
 * Analyzes ingredients text against a list of allergen keywords.
 * 
 * @param ingredientsText The raw OCR text from the label
 * @param allergens List of allergen strings (e.g., "chicken", "corn gluten")
 * @returns Object containing list of detected allergens and normalized text
 */
export const analyzeIngredients = (ingredientsText: string, allergens: string[]) => {
  if (!ingredientsText) return { matches: [], normalizedText: '' };

  const normalizedText = ingredientsText.toLowerCase();
  const matches: string[] = [];

  allergens.forEach((allergen) => {
    if (!allergen.trim()) return;
    
    const cleanAllergen = allergen.toLowerCase().trim();
    
    // We look for the allergen as a substring. 
    // Ideally, we'd use regex for word boundaries (\b), but ingredients often 
    // appear in compound words like "chicken meal".
    // A simple includes check is often safer for "chicken" matching "chicken meal".
    // However, strict boundary check prevents "corn" matching "corner".
    // For this MVP, we will use a word boundary regex for better accuracy if possible,
    // falling back to simple includes if the allergen is multi-word.
    
    try {
      // Escape special regex characters in the user input
      const escapedAllergen = cleanAllergen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escapedAllergen}`, 'i'); // Start of word match is usually sufficient
      if (regex.test(normalizedText)) {
        matches.push(allergen); // Push the original casing from user config
      }
    } catch (e) {
      // Fallback
      if (normalizedText.includes(cleanAllergen)) {
        matches.push(allergen);
      }
    }
  });

  // Deduplicate matches
  return {
    matches: Array.from(new Set(matches)),
    normalizedText
  };
};

/**
 * Helper to format the text with highlights for the UI.
 * This splits the text and returns an array of segments with a flag for highlighting.
 */
export const getHighlightedSegments = (text: string, matches: string[]) => {
  if (!text) return [];
  if (matches.length === 0) return [{ text, isMatch: false }];

  // Sort matches by length (descending) to match longest phrases first
  const sortedMatches = [...matches].sort((a, b) => b.length - a.length);
  
  // Escape for regex
  const patternString = sortedMatches
    .map(m => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
    
  const regex = new RegExp(`(${patternString})`, 'gi');
  
  const parts = text.split(regex);
  
  return parts.map(part => {
    // Check if this part matches one of our allergens (case-insensitive)
    const isMatch = sortedMatches.some(m => m.toLowerCase() === part.toLowerCase());
    return { text: part, isMatch };
  });
};