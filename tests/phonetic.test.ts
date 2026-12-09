import { describe, expect, it } from 'vitest';
import { phoneticMatch, termKey, textKeys, wordKey } from '../src/services/phonetic';

// Same cases as backend/tests/test_phonetic.py: both implementations must agree.
const groups = [
  ['نور', 'Nour', 'Nur', 'nour'],
  ['الهمامي', 'Hammami', 'Hamemi', 'hamami'],
  ['شيماء', 'Chaima', 'Shayma', 'Chayma'],
  ['محمد', 'Mohamed', 'Mohammed', 'Mhamed'],
  ['الطرابلسي', 'Trabelsi'],
  ['يوسف', 'Youssef', 'Yousef', 'Yusuf'],
  ['خالد', 'Khaled', 'Khalid'],
  ['التسجيل', 'tasjil', 'tasjiil'],
  ['حمزة', 'Hamza', '7amza'],
  ['قابس', 'Gabes', 'Qabis'],
];

describe('phonetic keys', () => {
  it.each(groups)('shares one key across spellings of %s', (...spellings) => {
    expect(new Set(spellings.map(wordKey)).size).toBe(1);
  });

  it('ignores the article in both scripts', () => {
    expect([...textKeys('El Hammami')]).toEqual([...textKeys('الهمامي')]);
  });

  it('never treats codes phonetically', () => {
    expect([wordKey('F01'), wordKey('CDIS-024'), wordKey('11020059')]).toEqual(['', '', '']);
    expect(wordKey('3aziza')).not.toBe('');
  });

  it('matches word prefixes while typing and ignores too-short keys', () => {
    const keys = textKeys('نور الهمامي');
    expect(phoneticMatch('Nou', keys)).toBe(false);
    expect(phoneticMatch('Nour', keys)).toBe(true);
    expect(phoneticMatch('hamm', keys)).toBe(true);
    expect(phoneticMatch('Sami', keys)).toBe(false);
    expect(termKey('Aziz')).toBe('');
  });
});
