import type { HybridInferencePreference } from '../types';

const STORAGE_KEY = 'madam_shama_hybrid_inference_pref';

export type OnDeviceAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export const ON_DEVICE_TEXT_CHAR_LIMIT = 3200;

let currentPreference: HybridInferencePreference = loadInitialPreference();
const listeners = new Set<(pref: HybridInferencePreference) => void>();

function loadInitialPreference(): HybridInferencePreference {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'prefer_on_device';
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'prefer_on_device' || raw === 'only_on_device' || raw === 'only_in_cloud') {
      return raw;
    }
  } catch {
    // Ignore storage access errors in restricted iframes
  }
  return 'prefer_on_device';
}

export function getHybridPreference(): HybridInferencePreference {
  return currentPreference;
}

export function setHybridPreference(next: HybridInferencePreference): void {
  currentPreference = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  } catch {
    // Non-fatal
  }
  for (const listener of listeners) {
    listener(next);
  }
}

export function subscribeHybridPreference(listener: (pref: HybridInferencePreference) => void): () => void {
  listeners.add(listener);
  listener(currentPreference);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Checks Chrome's built-in Prompt API (Gemini Nano) availability honestly without guessing.
 */
export async function detectOnDeviceModelStatus(): Promise<OnDeviceAvailability> {
  try {
    const g = globalThis as unknown as {
      LanguageModel?: { availability?: () => Promise<string> };
      ai?: { languageModel?: { capabilities?: () => Promise<{ available?: string }> } };
    };
    if (typeof g.LanguageModel?.availability === 'function') {
      const status = await g.LanguageModel.availability();
      if (status === 'available' || status === 'readily') return 'available';
      if (status === 'downloadable' || status === 'after-download') return 'downloadable';
      if (status === 'downloading') return 'downloading';
      return 'unavailable';
    }
    if (typeof g.ai?.languageModel?.capabilities === 'function') {
      const caps = await g.ai.languageModel.capabilities();
      if (caps?.available === 'readily') return 'available';
      if (caps?.available === 'after-download') return 'downloadable';
      return 'unavailable';
    }
  } catch {
    // Fall through to unavailable
  }
  return 'unavailable';
}
