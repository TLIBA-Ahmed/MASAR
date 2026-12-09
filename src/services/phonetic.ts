/**
 * Script-independent matching keys for Arabic, French and Tunisian Derja (Arabizi).
 * Mirror of backend/retrieval/phonetic.py — keep both in step (shared test cases).
 * "نور", "Nour", "Nur" -> "nr"; "التسجيل", "tasjil" -> "tsjl"; "حمزة", "7amza" -> "hmz".
 */
const ARABIC: Record<string, string> = {
  ب: 'b', ت: 't', ث: 't', ج: 'j', ح: 'h', خ: 'K', د: 'd', ذ: 'd', ر: 'r', ز: 'z', س: 's',
  ش: 'S', ص: 's', ض: 'd', ط: 't', ظ: 'd', غ: 'G', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm',
  ن: 'n', ه: 'h', پ: 'b', ڤ: 'f', گ: 'k', ڨ: 'k',
};
const ARABIC_SILENT = new Set('اأإآٱىةويءؤئع');
const ARABIZI: Record<string, string> = { '3': '', '2': '', '7': 'h', '9': 'k', '5': 'K', '8': 'G' };
const LATIN_DIGRAPHS: [string, string][] = [
  ['sch', 'S'], ['ch', 'S'], ['sh', 'S'], ['kh', 'K'], ['gh', 'G'], ['th', 't'],
  ['dh', 'd'], ['ph', 'f'], ['ou', ''], ['qu', 'k'], ['ck', 'k'],
];
const LATIN: Record<string, string> = { q: 'k', g: 'k', c: 'k', x: 'ks', v: 'f', p: 'b' };
const LATIN_SILENT = new Set('aeiouyw');
const CODE = /^(?:[a-z]{1,6}-?\d+|ch-[a-f0-9]+|\d+)$/;
const ARTICLES = ['el', 'al', 'ul'];

const fold = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[̀-ًͯ-ٰٟـ]/g, '');

export function wordKey(input: string): string {
  let word = fold(input).replace(/^[-'’]+|[-'’]+$/g, '');
  if (!word || CODE.test(word)) return '';
  const out: string[] = [];
  if (/[؀-ۿ]/.test(word)) {
    if (word.startsWith('ال') && word.length > 3) word = word.slice(2);
    else if (/^(وال|بال)/.test(word) && word.length > 4) word = word.slice(3);
    else if (word.startsWith('لل') && word.length > 4) word = word.slice(2);
    for (const ch of word) if (!ARABIC_SILENT.has(ch)) out.push(ARABIC[ch] ?? '');
  } else {
    for (const article of ARTICLES)
      if (word.startsWith(`${article}-`) && word.length > article.length + 2)
        word = word.slice(article.length + 1);
    word = word.replace(/c(?=[eiy])/g, 's');
    for (const [source, target] of LATIN_DIGRAPHS) word = word.split(source).join(target);
    for (const ch of word) {
      if (ch in ARABIZI) out.push(ARABIZI[ch]);
      else if (LATIN_SILENT.has(ch) || !/\p{L}/u.test(ch)) continue;
      else out.push(LATIN[ch] ?? ch);
    }
  }
  return out.join('').replace(/(.)\1+/g, '$1');
}

export function textKeys(text: string): Set<string> {
  const words = text.split(/[\s/·,.;:!?()«»"[\]{}]+/);
  const keys = new Set<string>();
  words.forEach((word, index) => {
    if (ARTICLES.includes(fold(word)) && index + 1 < words.length) return;
    const key = wordKey(word);
    if (key) keys.add(key);
  });
  return keys;
}

export function termKey(term: string) {
  const key = wordKey(term);
  return key.length >= 2 ? key : '';
}

/** True when the term's skeleton starts one of the text's word skeletons. */
export function phoneticMatch(term: string, keys: Set<string>) {
  const key = termKey(term);
  if (!key) return false;
  for (const candidate of keys) if (candidate.startsWith(key)) return true;
  return false;
}
