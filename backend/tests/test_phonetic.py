"""Cross-script keys: Arabic, French and Tunisian Arabizi spellings meet on one skeleton."""
import pytest
from backend.retrieval.phonetic import phonetic_match, term_key, text_keys, word_key


@pytest.mark.parametrize('spellings', [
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
])
def test_spellings_share_one_key(spellings):
    keys = {word_key(word) for word in spellings}
    assert len(keys) == 1, {word: word_key(word) for word in spellings}


def test_article_is_ignored_in_both_scripts():
    assert text_keys('El Hammami') == text_keys('الهمامي') == {'hm'}
    assert word_key('el-hammami') == 'hm'


def test_codes_are_never_phonetic():
    assert word_key('F01') == word_key('CDIS-024') == word_key('11020059') == ''
    assert word_key('3aziza') != ''


def test_prefix_match_while_typing():
    keys = text_keys('نور الهمامي')
    assert phonetic_match('Nou', keys) is False  # single consonant: too short to trust
    assert phonetic_match('Nour', keys)
    assert phonetic_match('hamm', keys)
    assert not phonetic_match('Sami', keys)


def test_short_keys_are_not_used():
    assert term_key('a') == term_key('Aziz') == ''


def test_strict_mode_for_long_text():
    keys = text_keys('nourriture équilibrée et lecture partagée')
    assert phonetic_match('Nur', keys) is True
    assert phonetic_match('Nur', keys, strict=True) is False
    assert phonetic_match('lecture', keys, strict=True)
    assert phonetic_match('lekture', keys, strict=True)
