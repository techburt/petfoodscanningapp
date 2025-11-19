export type Species = 'Dog' | 'Cat' | 'Other';

export interface Pet {
  id: string;
  name: string;
  species: Species;
  allergens: string[]; // List of allergen keywords
}

export interface ScanResult {
  id: string;
  petId: string;
  rawIngredientsText: string;
  detectedAllergens: string[];
  timestamp: number;
  imageUrl?: string;
}

export interface AnalysisResult {
  text: string;
  matches: string[];
}

export enum AppView {
  HOME = 'HOME',
  ADD_PET = 'ADD_PET',
  SCAN = 'SCAN',
  RESULTS = 'RESULTS'
}