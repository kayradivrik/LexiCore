import { describe, expect, it } from 'vitest';
import { validateEnglishOnlyMessage } from '../englishGuard';

describe('validateEnglishOnlyMessage', () => {
  it('allows natural English sentences, contractions, numbers, and URLs', () => {
    expect(validateEnglishOnlyMessage("Hey everyone! I'm practicing speaking English today.").ok).toBe(true);
    expect(validateEnglishOnlyMessage("Don't worry, let's review 20 flashcards at 8 PM!").ok).toBe(true);
    expect(validateEnglishOnlyMessage('Check this out: https://example.com/übung-test').ok).toBe(true);
    expect(validateEnglishOnlyMessage('').ok).toBe(true);
  });

  it('blocks Russian (Cyrillic) and transliterated Russian greetings', () => {
    expect(validateEnglishOnlyMessage('Привет, как дела?')).toEqual({ ok: false, reason: 'cyrillic' });
    expect(validateEnglishOnlyMessage('privet my friend')).toEqual({ ok: false, reason: 'non_english' });
  });

  it('blocks Turkish characters and ASCII Turkish words', () => {
    expect(validateEnglishOnlyMessage('Bugün İngilizce çalışıyorum')).toEqual({ ok: false, reason: 'turkish' });
    expect(validateEnglishOnlyMessage('merhaba kanka nasilsin')).toEqual({ ok: false, reason: 'turkish' });
  });

  it('blocks German umlauts/eszett and ASCII German words', () => {
    expect(validateEnglishOnlyMessage('Ich möchte heute Englisch üben')).toEqual({ ok: false, reason: 'german' });
    expect(validateEnglishOnlyMessage('hallo danke sehr gut')).toEqual({ ok: false, reason: 'german' });
  });
});
