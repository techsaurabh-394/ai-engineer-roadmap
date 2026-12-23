"""Tests for the toy BPE tokenizer (rag_tokenizer.py)."""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import rag_tokenizer as rt


def test_word_to_symbols():
    assert rt._word_to_symbols("ab") == ["a", "b", rt.END]


def test_train_bpe_learns_merges():
    merges = rt.train_bpe("low lower lowest low lower", num_merges=10)
    assert len(merges) > 0
    assert all(isinstance(p, tuple) and len(p) == 2 for p in merges)


def test_train_bpe_stops_when_no_repeated_pair():
    # A corpus with no repeated adjacent pair at all should yield zero merges.
    merges = rt.train_bpe("a", num_merges=10)
    assert merges == []


def test_build_vocab_includes_end_marker():
    merges = rt.train_bpe(rt.CORPUS, num_merges=10)
    vocab = rt.build_vocab(merges)
    assert rt.END in vocab
    assert vocab[rt.END] == 0


def test_build_vocab_ids_are_unique():
    merges = rt.train_bpe(rt.CORPUS, num_merges=30)
    vocab = rt.build_vocab(merges)
    assert len(vocab) == len(set(vocab.values()))


def test_tokenize_word_is_deterministic():
    merges = rt.train_bpe(rt.CORPUS, num_merges=30)
    a = rt.tokenize_word("lower", merges)
    b = rt.tokenize_word("lower", merges)
    assert a == b


def test_tokenize_word_ends_with_end_marker_suffix():
    merges = rt.train_bpe(rt.CORPUS, num_merges=30)
    tokens = rt.tokenize_word("lower", merges)
    assert tokens[-1].endswith(rt.END)


def test_tokenize_word_reassembles_to_original():
    # Stripping the end marker and joining the pieces should reproduce the word.
    merges = rt.train_bpe(rt.CORPUS, num_merges=30)
    for word in ["lower", "newest", "widest", "unseenxyz"]:
        tokens = rt.tokenize_word(word, merges)
        rebuilt = "".join(t.replace(rt.END, "") for t in tokens)
        assert rebuilt == word.lower()


def test_tokenize_whole_sentence_token_count_le_char_count():
    merges = rt.train_bpe(rt.CORPUS, num_merges=30)
    vocab = rt.build_vocab(merges)
    sentence = "the lower newest widest"
    result = rt.tokenize(sentence, merges, vocab)
    # Every token is at least one character (plus the end marker), so tokens
    # can never outnumber characters + end markers.
    assert len(result) <= len(sentence.replace(" ", "")) + len(sentence.split())


def test_tokenize_unknown_symbol_gets_minus_one_id():
    merges = rt.train_bpe("low lower", num_merges=5)
    vocab = rt.build_vocab(merges)
    result = rt.tokenize("zzz", merges, vocab)
    # "z" was never in the training corpus, so every symbol should be unknown (-1)
    # except possibly the shared end marker.
    ids = [item["id"] for item in result]
    assert -1 in ids


def test_trace_merges_first_step_is_raw_characters():
    merges = rt.train_bpe(rt.CORPUS, num_merges=20)
    steps = rt.trace_merges("lowest", merges)
    assert steps[0]["merge"] is None
    assert steps[0]["symbols"] == list("lowest") + [rt.END]


def test_trace_merges_last_step_matches_tokenize_word():
    merges = rt.train_bpe(rt.CORPUS, num_merges=30)
    steps = rt.trace_merges("lowest", merges)
    assert steps[-1]["symbols"] == rt.tokenize_word("lowest", merges)


def test_trace_merges_only_includes_applicable_merges():
    # Every step after the first must correspond to a merge that actually fired.
    merges = rt.train_bpe(rt.CORPUS, num_merges=30)
    steps = rt.trace_merges("lowest", merges)
    assert len(steps) - 1 <= len(merges)


def test_more_merges_never_increase_token_count_for_a_seen_word():
    # More training should split a familiar word into the same or fewer tokens.
    few = rt.train_bpe(rt.CORPUS, num_merges=5)
    many = rt.train_bpe(rt.CORPUS, num_merges=35)
    word = "lower"
    assert len(rt.tokenize_word(word, many)) <= len(rt.tokenize_word(word, few))


def test_corpus_and_sample_words_are_defined():
    assert isinstance(rt.CORPUS, str) and len(rt.CORPUS) > 0
    assert isinstance(rt.SAMPLE_WORDS, list) and len(rt.SAMPLE_WORDS) > 0
