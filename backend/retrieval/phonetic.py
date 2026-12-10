"""Script-independent matching keys for Arabic, French and Tunisian Derja (Arabizi).

A key is a consonant skeleton shared by every common spelling of a word:
"نور", "Nour", "Nur" -> "nr"; "الهمامي", "Hammami", "Hamemi", "El Hammami" -> "hm";
"شيماء", "Chaima", "Shayma" -> "sm"; "3aziza", "Aziza", "عزيزة" -> "z".
Keys are lossy on purpose: they widen recall, so callers rank exact matches first.
"""
import re
import unicodedata

_ARABIC = {
    'ب': 'b', 'ت': 't', 'ث': 't', 'ج': 'j', 'ح': 'h', 'خ': 'K', 'د': 'd', 'ذ': 'd',
    'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'S', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'd',
    'غ': 'G', 'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h',
    'پ': 'b', 'ڤ': 'f', 'گ': 'k', 'ڨ': 'k',
}
# Vowels, long-vowel carriers, ain/hamza and ta marbuta carry no skeleton consonant.
_ARABIC_SILENT = set('اأإآٱىةويءؤئع')
# Arabizi digits used in Tunisian Derja.
_ARABIZI = {'3': '', '2': '', '7': 'h', '9': 'k', '5': 'K', '8': 'G'}
_LATIN_DIGRAPHS = [('sch', 'S'), ('ch', 'S'), ('sh', 'S'), ('kh', 'K'), ('gh', 'G'), ('th', 't'),
                   ('dh', 'd'), ('ph', 'f'), ('ou', ''), ('qu', 'k'), ('ck', 'k')]
_LATIN = {'q': 'k', 'g': 'k', 'c': 'k', 'x': 'ks', 'v': 'f', 'p': 'b'}
_LATIN_SILENT = set('aeiouyw')
# Identifiers such as F01, CDIS-024, 11020059 are matched exactly, never phonetically.
_CODE = re.compile(r'^(?:[a-z]{1,6}-?\d+|ch-[a-f0-9]+|\d+)$')
_ARTICLES_LATIN = ('el', 'al', 'ul')


def _fold(text):
    text = unicodedata.normalize('NFD', text.lower())
    return ''.join(ch for ch in text if not unicodedata.combining(ch) and ch != 'ـ')


def word_key(word):
    """Skeleton of one word, or '' when the word is a code or has no consonant."""
    word = _fold(word).strip("-'’")
    if not word or _CODE.match(word):
        return ''
    if any('؀' <= ch <= 'ۿ' for ch in word):
        if word.startswith('ال') and len(word) > 3:
            word = word[2:]
        elif word.startswith(('وال', 'بال', 'لل')) and len(word) > 4:
            word = word[3:] if word[1] == 'ا' else word[2:]
        out = []
        for ch in word:
            if ch in _ARABIC_SILENT:
                continue
            if ch == 'ّ' and out:  # shadda: doubled consonant collapses anyway
                continue
            out.append(_ARABIC.get(ch, ''))
    else:
        for article in _ARTICLES_LATIN:
            if word.startswith(article + '-') and len(word) > len(article) + 2:
                word = word[len(article) + 1:]
        word = re.sub(r'c(?=[eiy])', 's', word)
        for source, target in _LATIN_DIGRAPHS:
            word = word.replace(source, target)
        out = []
        for ch in word:
            if ch in _ARABIZI:
                out.append(_ARABIZI[ch])
            elif ch in _LATIN_SILENT or not ch.isalpha():
                continue
            else:
                out.append(_LATIN.get(ch, ch))
    key = ''.join(out)
    return re.sub(r'(.)\1+', r'\1', key)


def text_keys(text):
    """Set of word skeletons present in a text (both scripts)."""
    words = re.split(r'[\s/·,.;:!?()«»"\[\]{}]+', text)
    keys = set()
    for index, word in enumerate(words):
        if _fold(word) in _ARTICLES_LATIN and index + 1 < len(words):
            continue
        key = word_key(word)
        if key:
            keys.add(key)
    return keys


def term_key(term):
    """Key for a query term; too-short skeletons are not used for matching."""
    key = word_key(term)
    return key if len(key) >= 2 else ''


def phonetic_match(term, keys, *, strict=False):
    """True when the term's skeleton starts a word skeleton of the text.

    strict (long narrative text): the skeleton must equal a word's skeleton, and
    prefixes count only from four consonants, so "Nur" never matches "nourriture".
    """
    key = term_key(term)
    if not key:
        return False
    if strict and len(key) < 4:
        return key in keys
    return any(candidate.startswith(key) for candidate in keys)
