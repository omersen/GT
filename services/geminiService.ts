import { GoogleGenAI } from "@google/genai";
import { Pair, Choice } from "../types";

export const analyzeGameResults = async (pairs: Pair[]): Promise<string> => {
  if (!process.env.API_KEY) {
    return "API Key not found. Cannot perform AI analysis.";
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // Format data for the prompt
  const gameSummary = pairs.map(p => {
    return `Pair ${p.id}: Player ${p.player1.id} (${p.player1.choice}) vs Player ${p.player2.id} (${p.player2.choice}). Scores: ${p.player1.score}-${p.player2.score}`;
  }).join('\n');

  const prompt = `
    You are a Game Theory Professor analyzing a classroom Prisoner's Dilemma simulation.
    
    Here are the results of the round:
    ${gameSummary}
    
    Please provide a brief, insightful analysis (max 150 words) covering:
    1. The overall level of cooperation vs. defection.
    2. Who played the "Nash Equilibrium" strategy (Defection) vs who played for the social optimum.
    3. A fun concluding remark about trust in this classroom.
    
    Keep the tone educational but engaging.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Failed to generate analysis. Please check console for details.";
  }
};