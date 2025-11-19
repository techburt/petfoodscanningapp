import { GoogleGenAI } from "@google/genai";

// Helper to convert file to base64
export const fileToGenerativePart = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove the data URL prefix (e.g., "data:image/jpeg;base64,")
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

/**
 * Uses Gemini 2.5 Flash to extract ingredient text from an image.
 */
export const extractIngredientsFromImage = async (base64Data: string, mimeType: string = 'image/jpeg'): Promise<string> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing. Please set the API_KEY environment variable.");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Data
            }
          },
          {
            text: "Extract the full ingredients list text from this image. Return ONLY the raw text of the ingredients. Do not include nutritional facts, calorie counts, or marketing text. If the image does not contain an ingredients list, return the string 'NO_INGREDIENTS_FOUND'."
          }
        ]
      }
    });

    const text = response.text;
    if (!text) return "";
    return text.trim();

  } catch (error) {
    console.error("Gemini OCR Error:", error);
    throw new Error("Failed to extract text from image. Please try again.");
  }
};