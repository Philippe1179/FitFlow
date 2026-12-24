import {genkit} from 'genkit';
import {fallback} from 'genkit/model/middleware';
import {googleAI} from '@genkit-ai/google-genai';

export const ai = genkit({
  plugins: [googleAI({ apiKey: process.env.GOOGLE_GENAI_API_KEY })],
  model: 'googleai/gemini-3.5-flash',
});

/**
 * Every prompt uses this. Google's free tier allows far fewer requests a day on
 * the main model than on Flash-Lite, so Flash-Lite takes over when the main
 * model has run out or is unavailable.
 */
export const backupModel = fallback(ai, {
  models: ['googleai/gemini-3.5-flash-lite'],
});
