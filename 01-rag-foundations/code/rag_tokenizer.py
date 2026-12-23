"""A real, tiny Byte-Pair Encoding (BPE) tokenizer, stdlib only.

This is the same algorithm production tokenizers (GPT, Llama, and friends) use,
shrunk down so you can watch every merge happen. Nothing here is simulated:
the merges are learned from a real training corpus, and tokenizing new text
replays those merges in order, exactly like the real thing.

Run:  python rag_tokenizer.py
"""
from collections import Counter

END = "</w>"  # marks the end of a word, so "low" and "lower" don't bleed together


def _word_to_symbols(word):
    """\"low\" -> [\"l\", \"o\", \"w\", \"</w>\"]: start every word as single characters."""
    return list(word) + [END]


def _pair_counts(corpus_symbols):
    """Count how often each neighbouring pair of symbols appears, across all words."""
    counts = Counter()
    for symbols, freq in corpus_symbols:
        for a, b in zip(symbols, symbols[1:]):
            counts[(a, b)] += freq
    return counts


def _merge_pair(corpus_symbols, pair):
    """Replace every occurrence of `pair` with the merged symbol, in every word."""
    a, b = pair
    merged = a + b
    new_corpus = []
    for symbols, freq in corpus_symbols:
        out, i = [], 0
        while i < len(symbols):
            if i < len(symbols) - 1 and symbols[i] == a and symbols[i + 1] == b:
                out.append(merged)
                i += 2
            else:
                out.append(symbols[i])
                i += 1
        new_corpus.append((out, freq))
    return new_corpus


def train_bpe(corpus_text, num_merges=40):
    """Learn a list of merges from `corpus_text`.

    Returns `merges`: an ordered list of (symbol_a, symbol_b) pairs. Order matters:
    tokenizing new text applies these merges in the same order they were learned.
    """
    word_freq = Counter(corpus_text.lower().split())
    corpus_symbols = [(_word_to_symbols(w), f) for w, f in word_freq.items()]

    merges = []
    for _ in range(num_merges):
        counts = _pair_counts(corpus_symbols)
        if not counts:
            break
        best_pair, best_count = max(counts.items(), key=lambda kv: (kv[1], kv[0]))
        if best_count < 2:
            break  # a pair that appears once isn't worth a merge
        merges.append(best_pair)
        corpus_symbols = _merge_pair(corpus_symbols, best_pair)
    return merges


def build_vocab(merges):
    """A fixed vocabulary: starting characters plus every merged symbol, each with an ID.

    Real tokenizers start from a much bigger base (all bytes); this one starts from
    whatever characters appear in the merges, which is enough to show how IDs work.
    """
    vocab = {END: 0}
    for a, b in merges:
        for sym in (a, b, a + b):
            if sym not in vocab:
                vocab[sym] = len(vocab)
    return vocab


def tokenize_word(word, merges):
    """Apply the learned merges, in order, to split one word into tokens."""
    symbols = _word_to_symbols(word.lower())
    for pair in merges:
        a, b = pair
        merged = a + b
        out, i = [], 0
        while i < len(symbols):
            if i < len(symbols) - 1 and symbols[i] == a and symbols[i + 1] == b:
                out.append(merged)
                i += 2
            else:
                out.append(symbols[i])
                i += 1
        symbols = out
    return symbols


def tokenize(text, merges, vocab=None):
    """Tokenize a whole piece of text. Returns a list of {token, id} dicts, one per token.

    Unknown symbols (not in vocab) get id -1: a real tokenizer would fall back to
    bytes; this toy one just flags them so you can see when the training corpus
    didn't cover something.
    """
    vocab = vocab if vocab is not None else build_vocab(merges)
    out = []
    for word in text.split():
        for sym in tokenize_word(word, merges):
            out.append({"token": sym, "id": vocab.get(sym, -1)})
    return out


def trace_merges(word, merges):
    """Like tokenize_word, but returns every intermediate step for display.

    Each step is {"merge": (a, b) or None, "symbols": [...]}. The first step
    (merge=None) is the starting character split.
    """
    symbols = _word_to_symbols(word.lower())
    steps = [{"merge": None, "symbols": list(symbols)}]
    for pair in merges:
        a, b = pair
        if not any(symbols[i] == a and symbols[i + 1] == b for i in range(len(symbols) - 1)):
            continue
        merged = a + b
        out, i = [], 0
        while i < len(symbols):
            if i < len(symbols) - 1 and symbols[i] == a and symbols[i + 1] == b:
                out.append(merged)
                i += 2
            else:
                out.append(symbols[i])
                i += 1
        symbols = out
        steps.append({"merge": [a, b], "symbols": list(symbols)})
    return steps


# A small corpus with repeated roots ("low", "new", "wid") so merges are easy to predict,
# plus a couple of made-up/rare words to show what happens outside the training data.
CORPUS = (
    "low lower lowest low lower "
    "new newer newest new newer new "
    "wide wider widest wide wider "
    "the cat sat on the mat the dog sat on the rug"
)
SAMPLE_WORDS = ["lower", "newest", "widening", "unseen12x"]

if __name__ == "__main__":
    merges = train_bpe(CORPUS, num_merges=40)
    vocab = build_vocab(merges)
    print(f"trained {len(merges)} merges from a {len(CORPUS.split())}-word corpus")
    print(f"vocabulary size: {len(vocab)}")
    print("\nfirst 10 merges learned, in order:")
    for i, (a, b) in enumerate(merges[:10]):
        print(f"  {i + 1}. {a!r} + {b!r} -> {a + b!r}")

    print("\ntokenizing words not seen verbatim in training:")
    for word in SAMPLE_WORDS:
        tokens = tokenize_word(word, merges)
        ids = [vocab.get(s, -1) for s in tokens]
        print(f"  {word:12} -> {tokens} -> ids {ids}")

    print("\nfull sentence:")
    sentence = "the newest widening is lower than the oldest"
    result = tokenize(sentence, merges, vocab)
    print(f"  {sentence!r}")
    print(f"  {len(sentence.split())} words -> {len(result)} tokens")
    for item in result:
        print(f"    {item['token']!r:10} id={item['id']}")

    print("\ntrace for 'lowest':")
    for step in trace_merges("lowest", merges):
        label = "start" if step["merge"] is None else f"merge {step['merge'][0]!r}+{step['merge'][1]!r}"
        print(f"  {label:22} {step['symbols']}")
