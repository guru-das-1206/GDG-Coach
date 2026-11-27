import type { StudentData } from '../types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PROFILE_PREFIX = 'madam_shama_local_profile_v1:';
const AI_CACHE_KEY = 'madam_shama_local_ai_cache_v1';
const MAX_AI_CACHE_ENTRIES = 60;

function resolveStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage disabled / private browsing
  }
  return null;
}

export function loadLocalProfile(uid: string, storage?: StorageLike | null): StudentData | null {
  const store = resolveStorage(storage);
  if (!store || !uid) return null;
  try {
    const raw = store.getItem(`${PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudentData;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.uid !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalProfile(uid: string, student: StudentData, storage?: StorageLike | null): boolean {
  const store = resolveStorage(storage);
  if (!store || !uid) return false;
  try {
    store.setItem(`${PROFILE_PREFIX}${uid}`, JSON.stringify(student));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalProfile(uid: string, storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store || !uid) return;
  try {
    store.removeItem(`${PROFILE_PREFIX}${uid}`);
  } catch {
    // Ignore storage removal errors
  }
}

interface AiCacheEnvelope {
  entries: Record<string, { value: unknown; expiresAt: number; touchedAt: number }>;
}

function readAiCacheEnvelope(store: StorageLike): AiCacheEnvelope {
  try {
    const raw = store.getItem(AI_CACHE_KEY);
    if (!raw) return { entries: {} };
    const parsed = JSON.parse(raw) as AiCacheEnvelope;
    if (parsed && parsed.entries && typeof parsed.entries === 'object') {
      return parsed;
    }
  } catch {
    // Ignore corrupted cache
  }
  return { entries: {} };
}

export function buildLocalAiCacheKey(namespace: string, parts: Array<string | number | boolean | undefined | null>): string {
  const normalized = parts
    .map((p) => String(p ?? '').toLowerCase().replace(/\s+/g, ' ').trim())
    .join('||');
  return `${namespace}:${normalized}`;
}

export function getLocalAiCache<T>(
  namespace: string,
  parts: Array<string | number | boolean | undefined | null>,
  now = Date.now(),
  storage?: StorageLike | null
): T | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  const key = buildLocalAiCacheKey(namespace, parts);
  const env = readAiCacheEnvelope(store);
  const entry = env.entries[key];
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    delete env.entries[key];
    try {
      store.setItem(AI_CACHE_KEY, JSON.stringify(env));
    } catch {
      // Non-fatal
    }
    return null;
  }
  return entry.value as T;
}

export function setLocalAiCache<T>(
  namespace: string,
  parts: Array<string | number | boolean | undefined | null>,
  value: T,
  ttlMs = 12 * 60 * 60 * 1000,
  now = Date.now(),
  storage?: StorageLike | null
): void {
  const store = resolveStorage(storage);
  if (!store) return;
  const key = buildLocalAiCacheKey(namespace, parts);
  const env = readAiCacheEnvelope(store);

  // Prune expired entries first
  for (const [k, v] of Object.entries(env.entries)) {
    if (!v || v.expiresAt <= now) {
      delete env.entries[k];
    }
  }

  env.entries[key] = {
    value,
    expiresAt: now + Math.max(60_000, ttlMs),
    touchedAt: now,
  };

  // Enforce bounded LRU size
  const keys = Object.keys(env.entries);
  if (keys.length > MAX_AI_CACHE_ENTRIES) {
    keys
      .sort((a, b) => (env.entries[a]?.touchedAt ?? 0) - (env.entries[b]?.touchedAt ?? 0))
      .slice(0, keys.length - MAX_AI_CACHE_ENTRIES)
      .forEach((k) => {
        delete env.entries[k];
      });
  }

  try {
    store.setItem(AI_CACHE_KEY, JSON.stringify(env));
  } catch {
    // If localStorage quota is tight, drop oldest half and retry once
    try {
      const remaining = Object.keys(env.entries)
        .sort((a, b) => (env.entries[b]?.touchedAt ?? 0) - (env.entries[a]?.touchedAt ?? 0))
        .slice(0, 15);
      const slim: AiCacheEnvelope = { entries: {} };
      for (const k of remaining) slim.entries[k] = env.entries[k];
      store.setItem(AI_CACHE_KEY, JSON.stringify(slim));
    } catch {
      // Ignore unrecoverable storage limit
    }
  }
}
