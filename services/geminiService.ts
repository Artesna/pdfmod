import { GoogleGenAI } from "@google/genai";

// Initialize the client
// Ideally, in a real app, we check if the key exists.
const apiKey = process.env.API_KEY || ''; 
const ai = new GoogleGenAI({ apiKey });

export const summarizePDFContent = async (text: string): Promise<string> => {
  if (!apiKey) return "API Key is missing. Unable to summarize.";

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Summarize the following text from a PDF document. Keep it concise, professional, and highlight key points using bullet points:\n\n${text.substring(0, 30000)}`, // Truncate to avoid token limits in this demo
    });

    return response.text || "No summary generated.";
  } catch (error) {
    console.error("Gemini Summarization Error:", error);
    return "Failed to generate summary. Please try again.";
  }
};

export const improveText = async (text: string): Promise<string> => {
  if (!apiKey) return text;
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Improve the grammar, clarity, and tone of the following text. Return ONLY the improved text:\n\n${text}`,
    });
    return response.text || text;
  } catch (error) {
    console.error("Gemini Improvement Error:", error);
    return text;
  }
};
