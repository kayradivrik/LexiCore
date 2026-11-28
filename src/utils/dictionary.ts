import { db } from '../db/db';
import type { DictionaryDefinition, DictionaryLookupResult } from '../types';
import { lookupInOfflineLexicon } from './lexicon';
import { speakText } from './speech';

interface RawDictPhonetic {
  text?: string;
  audio?: string;
}

interface RawDictDefinition {
  definition?: string;
  example?: string;
}

interface RawDictMeaning {
  partOfSpeech?: string;
  definitions?: RawDictDefinition[];
}

interface RawDictEntry {
  word?: string;
  phonetic?: string;
  phonetics?: RawDictPhonetic[];
  meanings?: RawDictMeaning[];
}

const memoryCache = new Map<string, DictionaryLookupResult>();

/**
 * Multi-tier zero-cost dictionary lookup:
 * 1) In-memory cache
 * 2) Persistent IndexedDB dictionaryCache
 * 3) Free Dictionary API (https://api.dictionaryapi.dev) when online
 * 4) Built-in 45,000-word Offline WordNet + CMU IPA Lexicon (works 100% offline!)
 * 5) Graceful offline fallback with Web Speech API pronunciation
 */
export async function lookupWord(rawWord: string): Promise<DictionaryLookupResult> {
  const word = rawWord
    .trim()
    .toLowerCase()
    .replace(/[^a-z'\s-]/g, '')
    .replace(/\s+/g, ' ');

  if (!word) {
    return {
      word: rawWord,
      phonetic: '',
      definitions: [],
      source: 'offline-fallback',
    };
  }

  const cached = memoryCache.get(word);
  if (cached) return cached;

  // 1. Check persistent IndexedDB cache
  try {
    const dbHit = await db.dictionaryCache.get(word);
    if (dbHit) {
      const result: DictionaryLookupResult = {
        word: dbHit.word,
        phonetic: dbHit.phonetic,
        audioUrl: dbHit.audioUrl,
        definitions: dbHit.definitions,
        source: 'indexeddb-cache',
      };
      memoryCache.set(word, result);
      return result;
    }
  } catch {
    // continue
  }

  // 2. If offline, resolve straight from our 45,000-word offline lexicon!
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return lookupOfflineOrFallback(word);
  }

  // 3. Online: query free dictionaryapi.dev, fallback to 45k offline lexicon if unavailable
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4500);

    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
      { signal: controller.signal }
    );
    window.clearTimeout(timeout);

    if (!response.ok) {
      return lookupOfflineOrFallback(word);
    }

    const entries = (await response.json()) as RawDictEntry[];
    if (!Array.isArray(entries) || entries.length === 0) {
      return lookupOfflineOrFallback(word);
    }

    const first = entries[0];
    let phonetic = first.phonetic || '';
    let audioUrl: string | undefined;

    for (const entry of entries) {
      if (entry.phonetics) {
        for (const p of entry.phonetics) {
          if (!phonetic && p.text) phonetic = p.text;
          if (!audioUrl && p.audio && p.audio.trim().length > 0) {
            audioUrl = p.audio.startsWith('//') ? `https:${p.audio}` : p.audio;
          }
        }
      }
    }

    const definitions: DictionaryDefinition[] = [];
    for (const entry of entries) {
      for (const meaning of entry.meanings || []) {
        const pos = meaning.partOfSpeech || 'word';
        for (const def of (meaning.definitions || []).slice(0, 2)) {
          if (def.definition) {
            definitions.push({
              partOfSpeech: pos,
              definition: def.definition,
              example: def.example,
            });
          }
        }
      }
    }

    const result: DictionaryLookupResult = {
      word: first.word || word,
      phonetic,
      audioUrl,
      definitions: definitions.slice(0, 5),
      source: 'api',
    };

    memoryCache.set(word, result);

    try {
      await db.dictionaryCache.put({
        word,
        phonetic: result.phonetic,
        audioUrl: result.audioUrl,
        definitions: result.definitions,
        cachedAt: Date.now(),
      });
    } catch {
      // non-fatal
    }

    return result;
  } catch {
    return lookupOfflineOrFallback(word);
  }
}

async function lookupOfflineOrFallback(word: string): Promise<DictionaryLookupResult> {
  const lexHit = await lookupInOfflineLexicon(word);
  if (lexHit) {
    const result: DictionaryLookupResult = {
      word: lexHit.word,
      phonetic: lexHit.ipa,
      definitions: [
        {
          partOfSpeech: lexHit.posLabel,
          definition: lexHit.definition,
          example: lexHit.example || undefined,
        },
      ],
      source: 'offline-lexicon',
    };
    memoryCache.set(word, result);
    return result;
  }

  return {
    word,
    phonetic: '',
    definitions: [],
    source: 'offline-fallback',
  };
}

/**
 * Plays dictionary audio URL if available and online; falls back automatically
 * to the device's offline Web Speech API (TTS) engine.
 */
export async function playPronunciation(
  text: string,
  audioUrl?: string,
  rate: number = 1.0,
  voiceName?: string
): Promise<void> {
  if (audioUrl && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const audio = new Audio(audioUrl);
      audio.playbackRate = rate;
      await audio.play();
      return;
    } catch {
      // Fallback to Web Speech API below
    }
  }
  speakText(text, { rate, voiceName });
}
