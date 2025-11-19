import React from 'react';

export const Disclaimer: React.FC = () => {
  return (
    <div className="bg-blue-50 border border-blue-100 rounded-lg p-3 mt-4">
      <p className="text-xs text-blue-800 text-center leading-relaxed">
        <strong>Disclaimer:</strong> This app is a helper tool only and may not detect every potential allergen. OCR accuracy varies by lighting and label quality. Always double-check ingredient lists manually and consult your veterinarian for medical advice.
      </p>
    </div>
  );
};