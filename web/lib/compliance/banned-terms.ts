// Compliance word check (HYPER spec article 1). The list lives in banned-terms.json and is shared
// with the Python pipeline (pipeline/summarize), so the site and the AI checks use the same words.
import list from "./banned-terms.json";

export const ADVICE_TERMS: string[] = list.advice;
export const AI_TERMS: string[] = [...list.advice, ...list.ai_only];

/** Banned terms found in `text` (each once, in list order). */
export function findBannedTerms(text: string, terms: string[] = ADVICE_TERMS): string[] {
  return terms.filter((t) => text.includes(t));
}
