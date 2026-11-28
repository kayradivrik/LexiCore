export interface TextToken {
  id: string;
  raw: string;
  normalized: string;
  isWord: boolean;
}

export interface ParsedSentence {
  id: string;
  text: string;
  tokens: TextToken[];
}

export interface ClozeParts {
  before: string;
  answer: string;
  after: string;
  matched: boolean;
}

/**
 * Splits raw English text (articles, docs, lyrics, subtitles) into sentences,
 * then tokenizes each sentence into clickable word tokens and non-word punctuation/spaces.
 */
export function tokenizeText(rawText: string): ParsedSentence[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  // Split by newlines first so lyrics/subtitles keep line structure, then by sentence boundaries
  const lines = cleaned.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const rawSentences: string[] = [];

  for (const line of lines) {
    // Strip common SRT subtitle indices or timestamps if pasted
    if (/^\d+$/.test(line) || /^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(line)) {
      continue;
    }
    const parts = line.match(/[^.!?]+[.!?]+["”')]*|[^.!?]+$/g);
    if (parts) {
      for (const p of parts) {
        const trimmed = p.trim();
        if (trimmed) rawSentences.push(trimmed);
      }
    }
  }

  return rawSentences.map((sentenceText, sIdx) => {
    const tokenRegex = /([A-Za-z]+(?:['’-][A-Za-z]+)*)|([^A-Za-z]+)/g;
    const tokens: TextToken[] = [];
    let match: RegExpExecArray | null;
    let tIdx = 0;

    while ((match = tokenRegex.exec(sentenceText)) !== null) {
      const raw = match[0];
      const isWord = Boolean(match[1]);
      tokens.push({
        id: `s${sIdx}-t${tIdx++}`,
        raw,
        normalized: isWord ? normalizeWord(raw) : '',
        isWord,
      });
    }

    return {
      id: `sentence-${sIdx}`,
      text: sentenceText,
      tokens,
    };
  });
}

export function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/^[^a-z]+|[^a-z]+$/g, '');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Automatically creates a Cloze (fill-in-the-blank) exercise from a saved card's
 * context sentence and target word/phrase (handles common inflections like -s, -ed, -ing).
 */
export function buildClozeSentence(contextSentence: string, targetWord: string): ClozeParts {
  const sentence = contextSentence.trim();
  const target = targetWord.trim();
  if (!sentence || !target) {
    return { before: sentence, answer: target, after: '', matched: false };
  }

  // 1. Exact phrase / word boundary match
  const exactRegex = new RegExp(`\\b(${escapeRegExp(target)})\\b`, 'i');
  const exactMatch = exactRegex.exec(sentence);
  if (exactMatch && exactMatch.index !== undefined) {
    return {
      before: sentence.slice(0, exactMatch.index),
      answer: exactMatch[1],
      after: sentence.slice(exactMatch.index + exactMatch[1].length),
      matched: true,
    };
  }

  // 2. Inflection-tolerant match for single words or phrasal verb head (e.g. troubleshoot -> troubleshooting, bring up -> brought up)
  const parts = target.split(/\s+/);
  if (parts.length === 1) {
    const stem = target.length > 4 ? target.replace(/e$/i, '') : target;
    const inflectRegex = new RegExp(
      `\\b(${escapeRegExp(stem)}[a-z]{0,5})\\b`,
      'i'
    );
    const inflectMatch = inflectRegex.exec(sentence);
    if (inflectMatch && inflectMatch.index !== undefined) {
      return {
        before: sentence.slice(0, inflectMatch.index),
        answer: inflectMatch[1],
        after: sentence.slice(inflectMatch.index + inflectMatch[1].length),
        matched: true,
      };
    }
  } else {
    // Multi-word phrase: allow inflection on first verb token (e.g. "makes complete sense" or "carrying out")
    const first = parts[0];
    const rest = parts.slice(1).map(escapeRegExp).join('\\s+');
    const stem = first.length > 3 ? first.slice(0, -1) : first;
    const phraseRegex = new RegExp(
      `\\b(${escapeRegExp(stem)}[a-z]{0,5}(?:\\s+[a-z]+)?\\s+${rest})\\b`,
      'i'
    );
    const phraseMatch = phraseRegex.exec(sentence);
    if (phraseMatch && phraseMatch.index !== undefined) {
      return {
        before: sentence.slice(0, phraseMatch.index),
        answer: phraseMatch[1],
        after: sentence.slice(phraseMatch.index + phraseMatch[1].length),
        matched: true,
      };
    }
  }

  return {
    before: sentence,
    answer: target,
    after: '',
    matched: false,
  };
}

/**
 * Checks whether a user's Cloze answer matches the expected blank (case/punctuation insensitive).
 */
export function isClozeAnswerCorrect(userInput: string, expectedAnswer: string, baseWord: string): boolean {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/[^a-z0-9'\s-]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const u = clean(userInput);
  if (!u) return false;
  return u === clean(expectedAnswer) || u === clean(baseWord);
}
