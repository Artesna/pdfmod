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
      contents: `Summarize the following text from a PDF document. Keep it concise, professional, and highlight key points using bullet points. Write the summary in Finnish:\n\n${text.substring(0, 30000)}`, 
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
      contents: `Improve the grammar, clarity, and tone of the following text. Write the response in Finnish. Return ONLY the improved text:\n\n${text}`,
    });
    return response.text || text;
  } catch (error) {
    console.error("Gemini Improvement Error:", error);
    return text;
  }
};

export const changeTone = async (text: string, tone: 'professional' | 'casual'): Promise<string> => {
  if (!apiKey) return text;
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Rewrite the following text to have a ${tone} tone. Write the response in Finnish. Return ONLY the rewritten text:\n\n${text}`,
    });
    return response.text || text;
  } catch (error) {
    console.error("Gemini Tone Change Error:", error);
    return text;
  }
};

export const summarizeSelection = async (text: string): Promise<string> => {
  if (!apiKey) return text;
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Summarize the following text concisely in Finnish. Return ONLY the summary:\n\n${text}`,
    });
    return response.text || text;
  } catch (error) {
    console.error("Gemini Selection Summary Error:", error);
    return text;
  }
};

export const refineText = async (text: string, instruction?: string): Promise<string> => {
  if (!apiKey) return text;
  
  try {
    const prompt = instruction 
      ? `Edit the following text according to these instructions: "${instruction}". Write the response in Finnish. Return ONLY the result:\n\n${text}`
      : `Improve the grammar and flow of the following text in Finnish. Return ONLY the result:\n\n${text}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || text;
  } catch (error) {
    console.error("Gemini Refine Error:", error);
    return text;
  }
};

export const refineTextOption = async (text: string, option: 'grammar' | 'professional' | 'concise' | 'expand' | 'casual'): Promise<string> => {
    if (!apiKey) return text;
    
    let instruction = "";
    switch(option) {
        case 'grammar': instruction = "Fix grammar and spelling errors. Keep the original meaning."; break;
        case 'professional': instruction = "Rewrite this to be more professional and formal."; break;
        case 'concise': instruction = "Shorten this text and make it more concise."; break;
        case 'expand': instruction = "Expand on this text with more detail and context."; break;
        case 'casual': instruction = "Rewrite this in a friendly, casual tone."; break;
    }

    return refineText(text, instruction);
};