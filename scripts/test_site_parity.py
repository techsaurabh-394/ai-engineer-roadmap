"""The labs on the site run JavaScript ports of the Python demos. These tests run that JavaScript
under node and compare it with the Python it was ported from.

How strict:
  * strings, integers, rankings, sampled tokens, chunk lists: must be identical.
  * every number shown on a page (formatted to 2-4 decimals): must be the identical string.
  * raw floats: identical when the code path only uses + - * / sqrt (and Python is >= 3.12, whose
    sum() is compensated: older Pythons add up in a plain loop and can differ in the last bit);
    within 1e-12 when exp/log/pow/sin/cos are involved, because V8 and the C library may round the
    last bit of those differently. That gap is fixed by the platform, not random, so it cannot flake.
"""
import json
import math
import os
import pathlib
import random
import shutil
import subprocess
import sys

import pytest

sys.path.insert(0, os.path.dirname(__file__))
import site_data as sd  # noqa: E402

SITE = pathlib.Path(__file__).resolve().parent / "site"
ROOT_CODE = pathlib.Path(__file__).resolve().parent.parent
P1, P3 = sd.P1, sd.P3
dec, sdemo = sd.load(P3 / "llm_decoding.py"), sd.load(P3 / "sampling_demo.py")
att, qkv, e2e = sd.load(P3 / "llm_attention.py"), sd.load(P3 / "llm_qkv.py"), sd.load(P3 / "llm_e2e_walkthrough.py")
vm, ch, bm = sd.load(P1 / "rag_vector_math.py"), sd.load(P1 / "rag_chunkers.py"), sd.load(P1 / "rag_bm25.py")
DATA = sd.labs()
EXACT_SUM = sys.version_info >= (3, 12)
NODE = shutil.which("node")


def js(cases):
    """Run [[op, *args], ...] through scripts/site/parity_node.js and return the results."""
    if NODE is None:
        if os.environ.get("CI"):
            pytest.fail("node is required in CI for the JS/Python parity tests")
        pytest.skip("node is not installed")
    r = subprocess.run([NODE, str(SITE / "parity_node.js")], input=json.dumps({"data": DATA, "cases": cases}),
                       capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout)
    assert len(out) == len(cases)
    return out


def norm(v):
    """Python value -> the shape the JS side sends back."""
    if isinstance(v, float) and math.isinf(v):
        return "-inf" if v < 0 else "inf"
    if isinstance(v, dict):
        return {k: norm(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [norm(x) for x in v]
    return v


def same(got, want, exact, path="$"):
    want = norm(want)
    if isinstance(want, bool) or isinstance(want, str) or want is None:
        assert got == want, f"{path}: {got!r} != {want!r}"
    elif isinstance(want, (int, float)):
        assert isinstance(got, (int, float)) and not isinstance(got, bool), f"{path}: {got!r} is not a number"
        if exact or isinstance(want, int):
            assert got == want, f"{path}: {got!r} != {want!r}"
        else:
            assert math.isclose(got, want, rel_tol=1e-12, abs_tol=1e-12), f"{path}: {got!r} !~ {want!r}"
    elif isinstance(want, list):
        assert isinstance(got, list) and len(got) == len(want), f"{path}: length {len(got) if isinstance(got, list) else got!r} != {len(want)}"
        for i, (g, w) in enumerate(zip(got, want)):
            same(g, w, exact, f"{path}[{i}]")
    elif isinstance(want, dict):
        assert isinstance(got, dict) and set(got) == set(want), f"{path}: keys {sorted(got)} != {sorted(want)}"
        for k in want:
            same(got[k], want[k], exact, f"{path}.{k}")
    else:
        raise TypeError(type(want))


def check(cases, expected, exact):
    for case, res, want in zip(cases, js(cases), expected):
        assert "ok" in res, f"{case[0]}{case[1:]!r}: JS raised {res.get('err')}"
        same(res["ok"], want, exact, f"{case[0]}{json.dumps(case[1:])[:120]}")


def pairs(d):
    return [[k, v] for k, v in d.items()]


def fmt_pairs(d, digits):
    return [[k, f"{v:.{digits}f}"] for k, v in d.items()]


# --------------------------------------------------------------- formatting, sum, RNG
def test_python_number_formatting_matches():
    rng = random.Random(7)
    xs = [0.0625, 0.125, 0.375, 2.5, 3.5, 0.5, 1.5, -0.0625, 1e-7, 123456.789, 0.9995, 0.0005, 1.0, -1.0, 0.1 + 0.2,
          1 / 3, 2 / 3, 1e16, 1.5e16, 5e-5, 1e-4, 0.00012345, 4.35, 2.675, 1.005, 0.045, 0.285, 1e15, 9007199254740993.0, 0.0, -0.0]
    xs += [rng.uniform(-5, 5) for _ in range(400)] + [rng.random() * 10 ** rng.randint(-8, 8) for _ in range(400)]
    xs += [k / 2 ** 10 for k in range(0, 1024, 7)] + [k / 2 ** 4 for k in range(-40, 41)]      # many exact ties
    cases, want = [], []
    for x in xs:
        for d in (0, 1, 2, 3, 4, 6):
            cases.append(["fixed", x, d]); want.append(f"{x:.{d}f}")
            cases.append(["round", x, d]); want.append(float(round(x, d)))
        cases.append(["repr", x]); want.append(repr(float(x)))
    check(cases, want, exact=True)


def test_sum_matches_builtin_sum():
    if not EXACT_SUM:
        pytest.skip("sum() is compensated only from Python 3.12")
    rng = random.Random(11)
    lists = [[0.1] * 10, [1e16, 1.0, -1e16], [1.0, 1e100, 1.0, -1e100], [0.1, 0.2, 0.3], []]
    lists += [[rng.uniform(-1, 1) * 10 ** rng.randint(-6, 6) for _ in range(rng.randint(1, 12))] for _ in range(500)]
    check([["sum", xs] for xs in lists], [sum(xs) for xs in lists], exact=True)


def test_whitespace_helpers_match_str_methods():
    texts = ["  a  b\tc\n\nd  ", "", "   ", "a b c　d", "x\x1cy\x1dz\x85w", "﻿a b", "one", " a b c "]
    cases = [["split", t] for t in texts] + [["strip", t] for t in texts]
    check(cases, [t.split() for t in texts] + [t.strip() for t in texts], exact=True)


def test_mersenne_twister_matches_random_module():
    seeds = [0, 1, 2, 3, 42, 123456789, 2 ** 31, 2 ** 32 - 1]
    def draws(seed, n):
        r = random.Random(seed)
        return [r.random() for _ in range(n)]

    check([["random", s, 60] for s in seeds], [draws(s, 60) for s in seeds], exact=True)
    pop, w = ["a", "b", "c", "d"], [0.5, 0.25, 0.2, 0.05]
    cases = [["choices", s, pop, w, 200] for s in seeds]
    want = [(lambda r: [r.choices(pop, weights=w)[0] for _ in range(200)])(random.Random(s)) for s in seeds]
    check(cases, want, exact=True)


# --------------------------------------------------------------- sampling lab
TEMPS = [round(0.1 * i, 1) for i in range(1, 31)]          # the slider: 0.1 .. 3.0
PS = [round(0.05 * i, 2) for i in range(1, 21)]           # the slider: 0.05 .. 1.00


def test_softmax_and_demo_top_p_match_sampling_demo():
    cases, want = [], []
    for t in TEMPS:
        cases.append(["softmax", sdemo.LOGITS, t]); want.append(sdemo.softmax(sdemo.LOGITS, t))
        for p in PS:
            probs = sdemo.softmax(sdemo.LOGITS, t)
            cases.append(["demo_top_p", sdemo.TOKENS, probs, p]); want.append(pairs(sdemo.top_p_filter(probs, p)))
    check(cases, want, exact=False)


def _chain_logits(t, k, p):
    probs = dict(zip(sdemo.TOKENS, sdemo.softmax(sdemo.LOGITS, t)))
    if k is not None:
        probs = dec.top_k_filter(probs, k)
    if p is not None:
        probs = dec.top_p_filter(probs, p)
    return probs


def _chain_table(prev, t, k, p):
    probs = dec.apply_temperature(dec.next_probs(prev), t)       # the body of llm_decoding.sample()
    if k is not None:
        probs = dec.top_k_filter(probs, k)
    if p is not None:
        probs = dec.top_p_filter(probs, p)
    return probs


def test_every_slider_position_of_the_sampling_lab_matches():
    """All 30 temperatures x every k x all 20 p values, for both sources: raw values and shown strings."""
    cases, want, shown = [], [], []
    ks = [None] + list(range(1, len(sdemo.TOKENS) + 1))
    for t in TEMPS:
        for k in ks:
            for p in [None] + PS:
                cases.append(["chain_logits", sdemo.TOKENS, sdemo.LOGITS, t, k, p])
                d = _chain_logits(t, k, p); want.append(pairs(d)); shown.append(fmt_pairs(d, 3))
    for prev in list(dec.NEXT) + ["unknown-word"]:
        n = len(dec.next_probs(prev))
        for t in TEMPS:
            for k in [None] + list(range(1, n + 1)):
                for p in [None] + PS:
                    cases.append(["chain_table", prev, t, k, p])
                    d = _chain_table(prev, t, k, p); want.append(pairs(d)); shown.append(fmt_pairs(d, 3))
    results = js(cases)
    assert len(cases) > 20000
    for case, res, w, s in zip(cases, results, want, shown):
        assert "ok" in res, (case, res)
        same(res["ok"], w, False, f"{case}")
        assert [[tok, f"{v:.3f}"] for tok, v in res["ok"]] == s, case     # what the page prints


def test_filters_match_llm_decoding_on_random_distributions():
    rng = random.Random(5)
    cases, want = [], []
    for _ in range(300):
        n = rng.randint(1, 9)
        raw = [rng.random() + 1e-3 for _ in range(n)]
        if rng.random() < 0.3:                         # ties are where a sort can go wrong
            raw[rng.randrange(n)] = raw[0]
        d = {f"t{i}": v / sum(raw) for i, v in enumerate(raw)}
        k, p, t = rng.randint(1, n), rng.choice(PS), rng.choice(TEMPS)
        cases += [["top_k", pairs(d), k], ["top_p", pairs(d), p], ["apply_temperature", pairs(d), t]]
        want += [pairs(dec.top_k_filter(d, k)), pairs(dec.top_p_filter(d, p)), pairs(dec.apply_temperature(d, t))]
    check(cases, want, exact=False)


def test_decoders_match_llm_decoding():
    cases, want = [], []
    for start in ["<start>", "the", "a", "my", "big", "cat", "nope"]:
        cases.append(["greedy", start, 10]); want.append(dec.greedy(start))
        for width in (1, 2, 3, 5):
            cases.append(["beam", width, start, 10]); want.append(list(dec.beam_search(width, start)))
        for seed in range(12):
            for k, p, t in [(None, None, 1.0), (2, None, 1.0), (None, 0.8, 1.0), (2, 0.9, 0.5), (3, 0.5, 2.0), (1, None, 3.0)]:
                cases.append(["sample", start, 10, k, p, t, seed])
                want.append(dec.sample(start, k=k, p=p, temperature=t, rng=random.Random(seed)))
    seqs = [dec.greedy(), dec.beam_search(2)[0], ["a", "cat", "ran", dec.END]]
    cases += [["logprob", s, "<start>"] for s in seqs]; want += [dec.sequence_logprob(s) for s in seqs]
    cases += [["count_kv", n, c] for n in (1, 10, 100, 1000) for c in (True, False)]
    want += [dec.count_kv_computations(n, c) for n in (1, 10, 100, 1000) for c in (True, False)]
    check(cases, want, exact=False)


def test_the_demo_printout_is_reproduced():
    """The exact lines `python llm_decoding.py` and `python sampling_demo.py` print."""
    got = js([["greedy", "<start>", 10], ["beam", 2, "<start>", 10], ["sample", "<start>", 10, 2, None, 1.0, 1],
              ["sample", "<start>", 10, None, 0.8, 1.0, 2]] + [["softmax", sdemo.LOGITS, t] for t in (0.2, 1.0, 2.0)])
    assert " ".join(got[0]["ok"]) == "the cat sat <end>" == " ".join(dec.greedy())
    assert " ".join(got[1]["ok"][0]) == " ".join(dec.beam_search(2)[0])
    assert got[2]["ok"] == dec.sample(k=2, rng=random.Random(1)) and got[3]["ok"] == dec.sample(p=0.8, rng=random.Random(2))
    for res, t in zip(got[4:], (0.2, 1.0, 2.0)):
        assert [f"{p:.2f}" for p in res["ok"]] == [f"{p:.2f}" for p in sdemo.softmax(sdemo.LOGITS, t)]


# --------------------------------------------------------------- attention explorer
def _rand_matrix(rng, n, m, step=0.5):
    return [[rng.randint(-4, 4) * step for _ in range(m)] for _ in range(n)]


def test_qkv_trace_matches_llm_qkv():
    rng = random.Random(3)
    xs = [qkv.X] + [_rand_matrix(rng, 3, 4) for _ in range(150)]
    cases, want = [], []
    for x in xs:
        for causal in (True, False):
            cases.append(["trace", x, qkv.W_Q, qkv.W_K, qkv.W_V, causal])
            want.append(qkv.attention_with_trace(x, qkv.W_Q, qkv.W_K, qkv.W_V, causal))
    results = js(cases)
    for case, res, w in zip(cases, results, want):
        assert "ok" in res, res
        for key in ("x", "q", "k", "v", "scores", "scaled", "mask", "masked", "d_k"):       # + - * / sqrt only
            same(res["ok"][key], w[key], EXACT_SUM, key)
        for key in ("weights", "output"):                                                       # softmax uses exp
            same(res["ok"][key], w[key], False, key)
            shown = [[f"{v:.3f}" for v in row] for row in w[key]]
            assert [[f"{v:.3f}" for v in row] for row in res["ok"][key]] == shown, (case, key)
    check([["param_count", 4, 2, False], ["param_count", 4096, None, False], ["param_count", 8, 4, True]],
          [qkv.qkv_param_count(4, 2), qkv.qkv_param_count(4096), qkv.qkv_param_count(8, 4, True)], exact=True)


def test_attention_functions_match_llm_attention():
    rng = random.Random(9)
    x = DATA["attention"]["x"]
    cases = [["sdpa", x, x, x, False], ["sdpa", x, x, x, True], ["mha", x, 2, False], ["mha", x, 2, True], ["mha", x, 4, True]]
    want = [list(att.scaled_dot_product_attention(x, x, x)), list(att.scaled_dot_product_attention(x, x, x, att.causal_mask(3))),
            list(att.multi_head_attention(x, 2)), list(att.multi_head_attention(x, 2, True)), list(att.multi_head_attention(x, 4, True))]
    for _ in range(60):
        n = rng.randint(1, 5)
        q, k, v = _rand_matrix(rng, n, 4, 0.25), _rand_matrix(rng, n, 4, 0.25), _rand_matrix(rng, n, 3, 0.25)
        c = rng.random() < 0.5
        cases.append(["sdpa", q, k, v, c])
        want.append(list(att.scaled_dot_product_attention(q, k, v, att.causal_mask(n) if c else None)))
    for seq, d in [(3, 4), (1, 2), (8, 8), (16, 6), (50, 4)]:
        cases.append(["pos_enc", seq, d]); want.append(att.sinusoidal_positional_encoding(seq, d))
    check(cases, want, exact=False)
    mats = [(_rand_matrix(rng, 3, 4, 0.1), _rand_matrix(rng, 4, 2, 0.1)) for _ in range(100)]
    check([["matmul", a, b] for a, b in mats], [att.matmul(a, b) for a, b in mats], exact=EXACT_SUM)


def test_toy_llm_matches_llm_e2e_walkthrough():
    texts = ["the cat sat on the", "the", "the dog ran", "cat", "the cat sat on the mat.", "The Dog sat on", "mat mat mat", "on the"]
    cases = [["toy_tokenize", t] for t in texts + ["Hello world.", " a.  b ", "."]]
    want = [e2e.tokenize(t) for t in texts + ["Hello world.", " a.  b ", "."]]
    check(cases, want, exact=True)
    fwd = js([["toy_forward", t] for t in texts])
    for t, res in zip(texts, fwd):
        assert "ok" in res, res
        w = e2e.forward(e2e.to_ids(e2e.tokenize(t)))
        same(res["ok"], w, False, t)
        assert [f"{p:.3f}" for p in res["ok"]["probs"]] == [f"{p:.3f}" for p in w["probs"]]
        assert [[f"{v:6.3f}" for v in row] for row in res["ok"]["block_outputs"][-1]] == [[f"{v:6.3f}" for v in row] for row in w["block_outputs"][-1]]
    gen = js([["toy_generate", t, 4] for t in texts] + [["toy_params"]])
    for t, res in zip(texts, gen):
        final, steps = e2e.generate(t, 4)
        assert res["ok"][0] == final, t
        same(res["ok"][1], [[s["next_id"], s["probs"]] for s in steps], False, t)
    assert gen[-1]["ok"] == e2e.parameter_count()
    assert "RangeError" in js([["toy_forward", "the banana"]])[0]["err"]


# --------------------------------------------------------------- similarity lab
def test_vector_math_matches_rag_vector_math():
    rng = random.Random(21)
    vecs = [([1, 2, 3], [2, 4, 6]), ([1, 2, 3], [3, 0, -1]), ([0.0, 0.0], [1.0, 2.0]), ([1.0, 0.2], [5.0, 5.0])]
    vecs += [([rng.randint(-10, 10) * 0.5 for _ in range(2)], [rng.randint(-10, 10) * 0.5 for _ in range(2)]) for _ in range(400)]
    vecs += [([rng.uniform(-3, 3) for _ in range(d)], [rng.uniform(-3, 3) for _ in range(d)]) for d in (2, 3, 8, 64) for _ in range(50)]
    cases, want, cases_pow, want_pow = [], [], [], []
    for a, b in vecs:
        cases += [["dot", a, b], ["norm", a], ["cosine", a, b]]
        want += [vm.dot(a, b), vm.norm(a), vm.cosine_similarity(a, b)]
        cases_pow.append(["euclid", a, b]); want_pow.append(vm.euclidean_distance(a, b))        # uses ** 2 (pow)
        if vm.norm(a):
            cases.append(["normalize", a]); want.append(vm.normalize(a))
    check(cases, want, exact=EXACT_SUM)
    check(cases_pow, want_pow, exact=False)
    shown = js(cases_pow)
    assert [f"{r['ok']:.3f}" for r in shown] == [f"{w:.3f}" for w in want_pow]
    docs, q = DATA["vectors"]["docs"], DATA["vectors"]["q"]
    rcases = [["rank", q, docs, m] for m in ("cosine", "dot", "euclidean")]
    rwant = [vm.rank(q, docs, m) for m in ("cosine", "dot", "euclidean")]
    for _ in range(200):
        qq = [rng.randint(-8, 8) * 0.5, rng.randint(-8, 8) * 0.5]
        for m in ("cosine", "dot", "euclidean"):
            rcases.append(["rank", qq, docs, m]); rwant.append(vm.rank(qq, docs, m))
    check(rcases, rwant, exact=True)


# --------------------------------------------------------------- chunking lab
TEXTS = [
    ch.SAMPLE,
    "One sentence only.",
    "",
    "   \n\n  ",
    "No full stop here just a long run of words that keeps going and going without any punctuation at all",
    "Short. Tiny! Is it? Yes.  Two  spaces.\nNew line.\n\nNew paragraph. End",
    "Unicode: café naïve 日本語の文章です。 emoji \U0001f600\U0001f680 done. Tabs\tand nbsp em space.",
    "word " * 120,
    "A.B.C. D.E.F.\n\n\n\nG. H.",
    "x" * 500,
]


def test_chunkers_match_rag_chunkers():
    cases, want = [], []
    for t in TEXTS:
        for size in (1, 5, 20, 60, 120, 200, 400):
            for overlap in (0, 1, 10, 50):
                if overlap < size:
                    cases.append(["fixed_chunks", t, size, overlap]); want.append(ch.fixed_size_chunks(t, size, overlap))
            cases.append(["recursive_chunks", t, size]); want.append(ch.recursive_chunks(t, size))
        for window in (1, 3, 12, 50):
            for stride in (1, 2, 6, 25, 60):
                cases.append(["sliding_chunks", t, window, stride]); want.append(ch.sliding_window_chunks(t, window, stride))
        for th in (0.0, 0.05, 0.1, 0.25, 0.5, 1.0):
            cases.append(["semantic_chunks", t, th]); want.append(ch.semantic_chunks(t, th))
        cases.append(["sentences", t]); want.append(ch.split_sentences(t))
        for ps, cs in ((400, 100), (200, 80), (60, 60)):
            cases.append(["parent_child", t, ps, cs])
            parents, children = ch.parent_child_chunks(t, ps, cs)
            want.append([pairs(parents), children])
    sents = ch.split_sentences(" ".join(TEXTS))
    for a in sents[:12]:
        for b in sents[:12]:
            cases.append(["jaccard", a, b]); want.append(ch.jaccard(a, b))
    assert len(cases) > 700
    check(cases, want, exact=True)


def test_the_lab_sliders_reproduce_the_demo_printout():
    got = js([["fixed_chunks", ch.SAMPLE, 60, 10], ["recursive_chunks", ch.SAMPLE, 120], ["sliding_chunks", ch.SAMPLE, 12, 6],
              ["semantic_chunks", ch.SAMPLE, 0.1]])
    assert [g["ok"] for g in got] == [ch.fixed_size_chunks(ch.SAMPLE, 60, 10), ch.recursive_chunks(ch.SAMPLE, 120),
                                      ch.sliding_window_chunks(ch.SAMPLE, 12, 6), ch.semantic_chunks(ch.SAMPLE, 0.1)]


# --------------------------------------------------------------- search lab
QUERIES = ["rotate refresh token", "refresh tokens", "caching", "ETag 304", "docker image size", "how long is an access token valid",
           "max-age", "the of and", "", "zzz", "Cache-Control", "small image", "tokens", "token", "cookie rotated", "fresh response seconds"]


def test_search_matches_rag_bm25():
    texts = [d["text"] for d in bm.DOCS]
    cases, want, exact_cases, exact_want = [], [], [], []
    for q in QUERIES:
        cases.append(["bm25_search", q, texts, len(texts), None]); want.append([list(x) for x in bm.BM25(texts).search(q, k=len(texts))])
        cases.append(["bm25_search", q, texts, 2, [0, 3, 4]]); want.append([list(x) for x in bm.BM25(texts).search(q, k=2, allowed={0, 3, 4})])
        exact_cases.append(["bm25_tokenize", q]); exact_want.append(bm.tokenize(q))
        exact_cases.append(["dense", q, texts, None]); exact_want.append([list(x) for x in bm.toy_dense_scores(q, texts)])
        exact_cases.append(["dense", q, texts, [1, 2]]); exact_want.append([list(x) for x in bm.toy_dense_scores(q, texts, {1, 2})])
        for filters, jsf in [(None, None), ({"year": ("gte", 2025)}, {"year": {"op": "gte", "target": 2025}}),
                             ({"team": "platform"}, {"team": "platform"}), ({"team": ["security", "x"], "year": ("lt", 2025)},
                                                                            {"team": ["security", "x"], "year": {"op": "lt", "target": 2025}}),
                             ({"missing": 1}, {"missing": 1})]:
            for k in (3, 5):
                exact_cases.append(["hybrid", q, bm.DOCS, k, jsf, 60]); exact_want.append(bm.hybrid_search(q, bm.DOCS, k=k, filters=filters))
    for term in ["tokens", "refresh", "docker", "nope", "etag"]:
        cases.append(["bm25_idf", term, texts]); want.append(bm.BM25(texts).idf(term))
    check(cases, want, exact=False)                      # BM25 uses log
    check(exact_cases, exact_want, exact=EXACT_SUM)      # trigram cosine and RRF: + * / sqrt only
    shown = js([["bm25_search", q, texts, len(texts), None] for q in QUERIES])
    for q, res in zip(QUERIES, shown):
        assert [[f"{s:.3f}", i] for s, i in res["ok"]] == [[f"{s:.3f}", i] for s, i in bm.BM25(texts).search(q, k=len(texts))], q
    rng = random.Random(4)
    rr = [[rng.sample(range(8), rng.randint(0, 8)) for _ in range(rng.randint(1, 4))] for _ in range(200)]
    check([["rrf", r, k] for r in rr for k in (60, 1)], [bm.reciprocal_rank_fusion(r, k) for r in rr for k in (60, 1)], exact=True)


def test_the_search_demo_printout_is_reproduced():
    texts, q = [d["text"] for d in bm.DOCS], "rotate refresh token"
    got = js([["bm25_search", q, texts, 5, None], ["dense", q, texts, None], ["hybrid", q, bm.DOCS, 3, None, 60],
              ["hybrid", q, bm.DOCS, 3, {"year": {"op": "gte", "target": 2025}}, 60]])
    assert [i for _, i in got[0]["ok"]] == [i for _, i in bm.BM25(texts).search(q)]
    assert [(round(s, 3), i) for s, i in got[1]["ok"]][:3] == [(round(s, 3), i) for s, i in bm.toy_dense_scores(q, texts)][:3]
    assert got[2]["ok"] == bm.hybrid_search(q, bm.DOCS) and got[3]["ok"] == bm.hybrid_search(q, bm.DOCS, filters={"year": ("gte", 2025)})


# --------------------------------------------------------------- the site ships what was tested
def test_site_data_comes_from_the_demo_modules():
    assert DATA["sampling"]["LOGITS"] == sdemo.LOGITS and DATA["sampling"]["TOKENS"] == sdemo.TOKENS
    assert {k: dict(v) for k, v in DATA["decoding"]["NEXT"].items()} == dec.NEXT
    assert DATA["qkv"]["X"] == qkv.X and DATA["qkv"]["W_V"] == qkv.W_V and DATA["toyllm"]["W_OUT"] == e2e.W_OUT
    assert DATA["chunking"]["SAMPLE"] == ch.SAMPLE and DATA["search"]["DOCS"] == bm.DOCS
    json.dumps(DATA)      # must be plain JSON


# --------------------------------------------------------------- rag_pipeline.py
def test_rag_pipeline_matches_python():
    rp = sd.load(P1 / "rag_pipeline.py")
    queries = ["How should refresh tokens be stored?", "What is an ETag?", "cap the steps of an agent loop", "quantum entanglement",
               "reranker reorders results", "How long does a refresh token last?", "multi-stage docker images", ""]
    for size in (60, 160, 400):
        cases, want = [], []
        for q in queries:
            cases.append(["pipe_run", q, rp.DOCS, sorted(rp.STOP), size, 3, 2])
            r = rp.run(q, size=size)
            want.append({"terms": r["terms"], "chunks": [[i["doc"], i["text"]] for i in r["index"]["items"]], "vocab": r["index"]["vocab"],
                         "qv": r["query_vector"], "hits": r["hits"], "ranked": r["ranked"], "ids": r["context_ids"],
                         "context": r["context"], "prompt": r["prompt"], "answer": r["answer"],
                         "vecs": [i["vector"] for i in r["index"]["items"]]})
        check(cases, want, exact=False)


# --------------------------------------------------------------- agent_trace.py
def test_agent_calculator_and_traces_match_python():
    at = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_trace.py")
    exprs = ["12*7+5", "2+3*4", "(2+3)*4", "7/2", "-3+5", "10/0", "1.2.3", "2+", "(2+3", "", "abc", "__import__('os')",
             "1/3", "0.1+0.2", "2*(3+4)*5", "-(2+3)", "100/8", "3 + 4 * 2", "9" * 200 + "*" + "9" * 200, "5-", "((1))"]
    check([["calc", e] for e in exprs], [at.calculator(e) for e in exprs], exact=True)
    cases, want = [], []
    for key, sc in at.SCENARIOS.items():
        for decide in ({}, {"save_note": False}):
            for cap in (2, 4, 6):
                cases.append(["agent_trace", sc["script"], sc["goal"], cap, sc["approve"], decide])
                want.append(at.run_trace(sc["script"], sc["goal"], cap, sc["approve"], decide))
    check(cases, want, exact=True)


# --------------------------------------------------------------- mcp
def test_mcp_server_matches_python():
    ms = sd.load(ROOT_CODE / "06-mcp" / "code" / "mcp_session.py")
    cases, want = [], []
    raws = [json.dumps(m) for _, _, m in ms.LIFECYCLE]
    cases.append(["mcp_replay", raws]); want.append([e["out"] for e in ms.replay(raws)])
    for key, m in ms.MISTAKES.items():
        if key == "tool_fails":
            continue          # the error text of a failure INSIDE a tool is language-specific; checked below
        rr = ([json.dumps(x) for x in ms.init_messages()] if m["init"] else []) + [m.get("raw") or json.dumps(m["msg"])]
        cases.append(["mcp_replay", rr]); want.append([e["out"] for e in ms.replay(rr)])
    extra = [json.dumps({"jsonrpc": "2.0", "id": 1, "method": "ping"}), "[]", json.dumps({"id": 1}),
             json.dumps({"jsonrpc": "2.0", "id": 2, "method": "resources/read", "params": {"uri": "x://no"}}),
             json.dumps({"jsonrpc": "2.0", "id": 3, "method": "prompts/get", "params": {"name": "summarize"}}),
             json.dumps({"jsonrpc": "2.0", "id": 4, "method": "prompts/list"}), json.dumps({"jsonrpc": "2.0", "id": 5, "method": "resources/list"}),
             json.dumps({"jsonrpc": "2.0", "id": 6, "method": "tools/call", "params": {"name": "word_count", "arguments": {"text": "a b  c"}}})]
    rr = [json.dumps(x) for x in ms.init_messages()] + extra
    cases.append(["mcp_replay", rr]); want.append([e["out"] for e in ms.replay(rr)])
    check(cases, want, exact=True)
    m = ms.MISTAKES["tool_fails"]
    rr = [json.dumps(x) for x in ms.init_messages()] + [json.dumps(m["msg"])]
    got = js([["mcp_replay", rr]])[0]["ok"][-1]
    assert got["result"]["isError"] is True and got["result"]["content"][0]["text"].startswith("Tool failed")


# --------------------------------------------------------------- prod_request_sim.py
def test_request_simulator_matches_python():
    rs = sd.load(ROOT_CODE / "07-production-ai" / "code" / "prod_request_sim.py")
    cases, want = [], []
    for name in rs.PATTERNS:
        for seed in (1, 7):
            tr = rs.make_traffic(name, 70, seed)
            cases.append(["traffic", name, 70, seed]); want.append(tr)
            for order in ("limit_first", "cache_first"):
                for ttl, rate, cap in ((30.0, 1.0, 3), (5.0, 0.5, 1), (0.0, 100.0, 100), (120.0, 2.0, 5)):
                    cases.append(["reqsim", tr, {"ttl": ttl, "rate": rate, "capacity": cap, "order": order, "llmMs": 1800, "cacheMs": 15, "price": 0.01}])
                    want.append(rs.simulate(tr, ttl=ttl, rate=rate, capacity=cap, order=order))
    check(cases, want, exact=False)


# --------------------------------------------------------------- tokenization lab (rag_tokenizer.py)
def test_bpe_training_matches_python():
    tok = sd.load(P1 / "rag_tokenizer.py")
    corpora = [
        tok.CORPUS,
        "a a a b b c",
        "low lower lowest",
        "the quick brown fox the quick",
        "x",
        "a",
    ]
    cases, want = [], []
    for corpus in corpora:
        for n in (0, 1, 5, 20, 40, 100):
            cases.append(["train_bpe", corpus, n])
            want.append([list(p) for p in tok.train_bpe(corpus, n)])
    check(cases, want, exact=True)


def test_vocab_matches_python():
    tok = sd.load(P1 / "rag_tokenizer.py")
    merges = tok.train_bpe(tok.CORPUS, 40)
    js_merges = [list(p) for p in merges]
    got = js([["build_vocab", js_merges]])[0]
    assert "ok" in got, got
    assert got["ok"] == tok.build_vocab(merges)


def test_tokenize_word_matches_python():
    tok = sd.load(P1 / "rag_tokenizer.py")
    merges = tok.train_bpe(tok.CORPUS, 40)
    js_merges = [list(p) for p in merges]
    words = ["lower", "lowest", "newest", "widening", "unseen12x", "THE", "Cat", "a", ""]
    cases = [["tokenize_word", w, js_merges] for w in words]
    want = [tok.tokenize_word(w, merges) for w in words]
    check(cases, want, exact=True)


def test_tokenize_sentence_matches_python():
    tok = sd.load(P1 / "rag_tokenizer.py")
    merges = tok.train_bpe(tok.CORPUS, 40)
    js_merges = [list(p) for p in merges]
    vocab = tok.build_vocab(merges)
    sentences = [
        "the newest widening is lower than the oldest",
        "low lower lowest",
        "",
        "unseen words here zzz",
    ]
    cases = [["tokenize", s, js_merges, vocab] for s in sentences]
    want = [[[d["token"], d["id"]] for d in tok.tokenize(s, merges, vocab)] for s in sentences]
    check(cases, want, exact=True)


def test_trace_merges_matches_python():
    tok = sd.load(P1 / "rag_tokenizer.py")
    merges = tok.train_bpe(tok.CORPUS, 40)
    js_merges = [list(p) for p in merges]
    for word in ["lowest", "lower", "newest", "widening", "unseenxyz"]:
        cases = [["trace_merges", word, js_merges]]
        py_steps = tok.trace_merges(word, merges)
        want = [[[list(s["merge"]) if s["merge"] else None, s["symbols"]] for s in py_steps]]
        check(cases, want, exact=True)


def test_tokenizer_site_data_matches_demo_module():
    tok = sd.load(P1 / "rag_tokenizer.py")
    assert tok.CORPUS and tok.SAMPLE_WORDS
    merges = tok.train_bpe(tok.CORPUS, 40)
    assert len(merges) > 0
    vocab = tok.build_vocab(merges)
    assert tok.END in vocab and vocab[tok.END] == 0


# --------------------------------------------------------------- transformer block lab (llm_block.py)
def test_layer_norm_and_rms_norm_match_python():
    lb = sd.load(P3 / "llm_block.py")
    rng = random.Random(13)
    vecs = [[2.0, 4.0, 6.0, 8.0], [3.0, -4.0, 0.0, 5.0], [1.0, 1.0, 1.0, 1.0]]
    vecs += [[rng.uniform(-5, 5) for _ in range(rng.randint(2, 8))] for _ in range(100)]
    cases, want = [], []
    for v in vecs:
        cases.append(["layer_norm", v, None, None]); want.append(lb.layer_norm(v))
        cases.append(["rms_norm", v, None]); want.append(lb.rms_norm(v))
        gamma = [2.0] * len(v)
        beta = [1.0] * len(v)
        cases.append(["layer_norm", v, gamma, beta]); want.append(lb.layer_norm(v, gamma, beta))
    check(cases, want, exact=False)


def test_activations_match_python():
    lb = sd.load(P3 / "llm_block.py")
    rng = random.Random(17)
    xs = [-5.0, -1.0, -0.001, 0.0, 0.001, 1.0, 3.0, 5.0] + [rng.uniform(-6, 6) for _ in range(200)]
    cases = [["relu", x] for x in xs] + [["gelu", x] for x in xs] + [["silu", x] for x in xs]
    want = [lb.relu(x) for x in xs] + [lb.gelu(x) for x in xs] + [lb.silu(x) for x in xs]
    check(cases, want, exact=False)


def test_ffn_and_swiglu_match_python():
    lb = sd.load(P3 / "llm_block.py")
    rng = random.Random(19)
    d = 4
    w1 = lb.fixed_matrix(16, d, seed=1)
    w2 = lb.fixed_matrix(d, 16, seed=2)
    wg, wu, wd = lb.fixed_matrix(16, d, seed=3), lb.fixed_matrix(16, d, seed=4), lb.fixed_matrix(d, 16, seed=5)
    xs = [[1.0, 2.0, 3.0, 4.0], [0.5, -1.0, 2.0, 0.0]] + [[rng.uniform(-3, 3) for _ in range(d)] for _ in range(50)]
    cases, want = [], []
    for x in xs:
        cases.append(["ffn", x, w1, w2]); want.append(lb.ffn(x, w1, w2))
        cases.append(["swiglu_ffn", x, wg, wu, wd]); want.append(lb.swiglu_ffn(x, wg, wu, wd))
    check(cases, want, exact=False)


def test_block_forward_matches_python_both_styles():
    lb = sd.load(P3 / "llm_block.py")
    x = [[1.0, 2.0, 3.0, 4.0], [0.5, -1.0, 2.0, 0.0], [3.0, 1.0, -2.0, 1.0]]
    weights = lb.make_weights(4)
    js_weights = {"w1": weights["w1"], "w2": weights["w2"]}
    for pre in (True, False):
        cases = [["block_forward", x, js_weights, pre]]
        want = [lb.block_forward(x, weights, pre_norm=pre)]
        check(cases, want, exact=False)


def test_depth_experiment_and_gradient_factor_match_python():
    lb = sd.load(P3 / "llm_block.py")
    cases, want = [], []
    for depth in (1, 10, 50, 100):
        for residual in (True, False):
            cases.append(["depth_experiment", depth, 0.5, residual, None])
            want.append(lb.depth_experiment(depth, 0.5, residual))
            cases.append(["residual_gradient_factor", depth, 0.5, residual])
            want.append(lb.residual_gradient_factor(depth, 0.5, residual))
    check(cases, want, exact=False)


def test_param_counts_match_python():
    lb = sd.load(P3 / "llm_block.py")
    cases, want = [], []
    for d_model in (64, 512, 4096):
        for swiglu in (False, True):
            cases.append(["param_counts_block", d_model, 4, swiglu])
            want.append(lb.param_counts(d_model, swiglu=swiglu))
    check(cases, want, exact=True)


def test_block_demo_printout_is_reproduced():
    lb = sd.load(P3 / "llm_block.py")
    v = [2.0, 4.0, 6.0, 8.0]
    got = js([["layer_norm", v, None, None], ["rms_norm", v, None],
              ["depth_experiment", 50, 0.5, True, None], ["depth_experiment", 50, 0.5, False, None],
              ["param_counts_block", 4096, 4, False]])
    assert "ok" in got[0] and [round(a, 3) for a in got[0]["ok"]] == [round(a, 3) for a in lb.layer_norm(v)]
    assert [round(a, 3) for a in got[1]["ok"]] == [round(a, 3) for a in lb.rms_norm(v)]
    py_with_res = lb.depth_experiment(50, residual=True)
    assert [round(got[2]["ok"][i], 1) for i in (0, 9, 49)] == [round(py_with_res[i], 1) for i in (0, 9, 49)]
    assert got[4]["ok"] == lb.param_counts(4096)


# --------------------------------------------------------------- agent memory lab (agent_memory.py)
def test_short_term_memory_window_matches_python():
    am = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_memory.py")
    cases, want = [], []
    for max_msgs in (1, 2, 4, 10):
        msgs = [["user", "message " + str(i)] for i in range(7)]
        cases.append(["stm_window", max_msgs, msgs])
        stm = am.ShortTermMemory(max_messages=max_msgs)
        for role, content in msgs:
            stm.add(role, content)
        want.append([[m["role"], m["content"]] for m in stm.messages()])
    check(cases, want, exact=True)


def test_long_term_memory_search_matches_python():
    am = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_memory.py")
    texts = ["Paris is the capital of France", "The deploy script lives in scripts deploy",
             "Deploy on Fridays is forbidden", "Staging database password rotates every 30 days"]
    queries = ["how to deploy the script", "bananas", "deploy", "capital city of France", ""]
    cases, want = [], []
    for q in queries:
        for k in (1, 2, 10):
            cases.append(["ltm_search", texts, q, k])
            ltm = am.LongTermMemory()
            for t in texts:
                ltm.save(t)
            want.append(ltm.search(q, k=k))
    check(cases, want, exact=True)


def test_episodic_memory_recall_and_failures_match_python():
    am = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_memory.py")
    episodes = [
        ["deploy staging", ["deploy"], "failure", "migrate first"],
        ["write report", ["draft"], "success", ""],
        ["deploy staging", ["migrate", "deploy"], "success", ""],
        ["deploy production", ["migrate", "deploy", "verify"], "success", ""],
    ]
    queries = ["deploy to staging", "unrelated thing", "deploy", "report writing"]
    cases, want = [], []
    for q in queries:
        for k in (1, 2, 10):
            cases.append(["episodic_recall", episodes, q, k])
            epi = am.EpisodicMemory()
            for task, actions, outcome, lesson in episodes:
                epi.record(task, actions, outcome, lesson)
            recalled = epi.recall(q, k=k)
            want.append([[e["t"], e["task"], e["actions"], e["outcome"], e["lesson"]] for e in recalled])
    cases.append(["episodic_failures", episodes])
    epi = am.EpisodicMemory()
    for task, actions, outcome, lesson in episodes:
        epi.record(task, actions, outcome, lesson)
    fails = epi.failures()
    want.append([[e["t"], e["task"], e["actions"], e["outcome"], e["lesson"]] for e in fails])
    check(cases, want, exact=True)


def test_semantic_memory_matches_python():
    am = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_memory.py")
    facts = [["User", "city", "Pune"], ["user", "city", "Delhi"], ["USER", "timezone", "IST"]]
    cases = [["semantic_about", facts, "user"], ["semantic_about", facts, "USER"], ["semantic_about", facts, "nobody"]]
    sem = am.SemanticMemory()
    for subj, rel, val in facts:
        sem.set(subj, rel, val)
    want = [sem.about("user"), sem.about("USER"), sem.about("nobody")]
    check(cases, want, exact=True)


def test_build_context_matches_python():
    am = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_memory.py")
    stm_max, stm_msgs = 2, [["user", "hi"]]
    ltm_texts = ["invoice numbers start with INV"]
    sem_facts = [["user", "name", "Asha"]]
    question = "what do invoice numbers look like"
    got = js([["build_context_mem", stm_max, stm_msgs, ltm_texts, sem_facts, question, "user"]])
    assert "ok" in got[0], got[0]
    stm = am.ShortTermMemory(stm_max)
    for role, content in stm_msgs:
        stm.add(role, content)
    ltm = am.LongTermMemory()
    for t in ltm_texts:
        ltm.save(t)
    sem = am.SemanticMemory()
    for subj, rel, val in sem_facts:
        sem.set(subj, rel, val)
    want = am.build_context(question, stm, ltm, sem)
    assert got[0]["ok"] == want


# --------------------------------------------------------------- graph RAG lab (adv_graph_rag.py)
def test_triple_store_entity_linking_matches_python():
    gr = sd.load(ROOT_CODE / "02-advanced-rag" / "code" / "adv_graph_rag.py")
    triples = [list(t) for t in gr.TRIPLES]
    questions = [
        "Who owns billing-service?",
        "Who manages the team that owns billing-service?",
        "What hosts postgres-main?",
        "Tell me about search-service and Discovery Team",
        "nothing relevant here",
    ]
    cases = [["find_entities", q, triples] for q in questions]
    want = [gr.find_entities(q, gr.TripleStore(gr.TRIPLES)) for q in questions]
    check(cases, want, exact=True)


def test_multi_hop_matches_python_at_every_depth():
    gr = sd.load(ROOT_CODE / "02-advanced-rag" / "code" / "adv_graph_rag.py")
    triples = [list(t) for t in gr.TRIPLES]
    starts = ["billing-service", "Priya", "postgres-main", "Lena", "search-service"]
    cases, want = [], []
    for start in starts:
        for max_hops in (0, 1, 2, 3):
            cases.append(["multi_hop", triples, start, max_hops])
            want.append([list(t) for t in gr.multi_hop(gr.TripleStore(gr.TRIPLES), start, max_hops)])
    check(cases, want, exact=True)


def test_follow_path_matches_python():
    gr = sd.load(ROOT_CODE / "02-advanced-rag" / "code" / "adv_graph_rag.py")
    triples = [list(t) for t in gr.TRIPLES]
    paths = [
        ("billing-service", ["owned_by"]),
        ("billing-service", ["owned_by", "managed_by"]),
        ("billing-service", ["owned_by", "managed_by", "reports_to"]),
        ("billing-service", ["depends_on", "hosted_in"]),
        ("search-service", ["owned_by", "managed_by"]),
        ("billing-service", ["no_such_relation"]),
    ]
    cases = [["follow_path", triples, start, rels] for start, rels in paths]
    want = [gr.follow_path(gr.TripleStore(gr.TRIPLES), start, rels) for start, rels in paths]
    check(cases, want, exact=True)


def test_graph_context_matches_python():
    gr = sd.load(ROOT_CODE / "02-advanced-rag" / "code" / "adv_graph_rag.py")
    triples = [list(t) for t in gr.TRIPLES]
    questions = [
        "Who manages the team that owns billing-service?",
        "What hosts postgres-main?",
        "Who manages search-service's team?",
        "irrelevant question",
    ]
    cases, want = [], []
    for q in questions:
        for max_hops in (1, 2, 3):
            cases.append(["graph_context", q, triples, max_hops])
            want.append(gr.graph_context(q, gr.TripleStore(gr.TRIPLES), max_hops))
    check(cases, want, exact=True)


def test_graph_rag_demo_printout_is_reproduced():
    gr = sd.load(ROOT_CODE / "02-advanced-rag" / "code" / "adv_graph_rag.py")
    triples = [list(t) for t in gr.TRIPLES]
    q = "Who manages the team that owns billing-service?"
    got = js([["find_entities", q, triples], ["follow_path", triples, "billing-service", ["owned_by", "managed_by"]],
              ["graph_context", q, triples, 2]])
    assert got[0]["ok"] == gr.find_entities(q, gr.TripleStore(gr.TRIPLES))
    assert got[1]["ok"] == gr.follow_path(gr.TripleStore(gr.TRIPLES), "billing-service", ["owned_by", "managed_by"])
    assert got[2]["ok"] == gr.graph_context(q, gr.TripleStore(gr.TRIPLES))


# --------------------------------------------------------------- ReAct loop (agent_react.py)
def test_react_tool_specs_match_python():
    ar = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_react.py")
    check([["react_tool_specs"]], [ar.tool_specs()], exact=True)


def test_react_validate_args_matches_python():
    ar = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_react.py")
    schema = ar.TOOLS["multiply"]["schema"]
    arg_sets = [{"a": 2, "b": 3.5}, {"a": 2}, {"a": "2", "b": 3}, {"a": 1, "b": 2, "c": 3}, {"a": True, "b": 2}, "not a dict"]
    cases = [["react_validate_args", schema, a] for a in arg_sets]
    want = [ar.validate_args(schema, a) for a in arg_sets]
    check(cases, want, exact=True)


def test_react_dispatch_matches_python():
    ar = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_react.py")
    calls = [("multiply", {"a": 6, "b": 7}), ("multiply", {"a": 2, "b": 3.5}), ("nope", {}),
             ("lookup", {}), ("lookup", {"topic": "FRANCE"}), ("lookup", {"topic": "atlantis"})]
    cases = [["react_dispatch", name, args] for name, args in calls]
    want = [ar.dispatch(name, args) for name, args in calls]
    check(cases, want, exact=True)


def test_react_parse_matches_python():
    ar = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_react.py")
    texts = ["Thought: x\nFinal Answer: 42", 'Action: lookup\nAction Input: {"topic": "japan"}', "I am just chatting"]
    cases, want = [], []
    for t in texts:
        cases.append(["react_parse", t])
        want.append(list(ar.parse(t)))
    check(cases, want, exact=True)
    # malformed JSON: error TYPE must match, but the exact message text is JS-engine specific (V8 vs CPython)
    got = js([["react_parse", "Action: lookup\nAction Input: {bad json}"]])[0]
    py_parsed = ar.parse("Action: lookup\nAction Input: {bad json}")
    assert got["ok"][0] == py_parsed[0] == "error"
    assert got["ok"][1].startswith("Action Input is not valid JSON:")
    assert py_parsed[1].startswith("Action Input is not valid JSON:")


def test_react_run_matches_python():
    ar = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_react.py")
    scripts = [
        (ar.DEMO_SCRIPT, "double France?", 5),
        (["no format here", "Final Answer: ok"], "q", 5),
        (['Action: lookup\nAction Input: {"topic": "japan"}'], "q", 3),
    ]
    cases, want = [], []
    for replies, question, max_steps in scripts:
        cases.append(["react_run", replies, question, max_steps])
        answer, trace = ar.run_react(ar.ScriptedLLM(replies), question, max_steps)
        want.append([answer, trace])
    check(cases, want, exact=True)


# --------------------------------------------------------------- Multi-agent orchestration (agent_multi.py)
def _decision_approver(decisions):
    """Build an approver callback from a fixed list of True/False decisions, consumed in order --
    mirrors how the JS port replays the same list instead of a live human callback."""
    it = iter(decisions)

    def approver(tool, preview):
        try:
            return next(it)
        except StopIteration:
            return False

    return approver


def test_multiagent_run_matches_python():
    amu = sd.load(ROOT_CODE / "04-agentic-ai" / "code" / "agent_multi.py")
    scenarios = [
        # (goal, decisions, allowed_tools, risky_tools, max_steps, max_revisions)
        ("agents", [], ("write_text", "add_example", "send_email"), ("send_email",), 10, 2),
        ("agents and email it", [True], ("write_text", "add_example", "send_email"), ("send_email",), 10, 2),
        ("agents and email it", [False], ("write_text", "add_example", "send_email"), ("send_email",), 10, 2),
        ("agents", [], ("write_text", "add_example"), ("send_email",), 10, 2),
        ("agents", [], ("write_text", "add_example", "send_email"), ("send_email",), 1, 2),
        ("agents and email it", [True], ("write_text", "add_example", "send_email"), ("send_email",), 1, 2),
    ]
    cases, want = [], []
    for goal, decisions, allowed, risky, max_steps, max_revisions in scenarios:
        cases.append(["multiagent_run", goal, decisions, list(allowed), list(risky), max_steps, max_revisions])
        want.append(amu.run_pipeline(goal, _decision_approver(decisions), allowed_tools=allowed,
                                      risky_tools=risky, max_steps=max_steps, max_revisions=max_revisions))
    check(cases, want, exact=True)


# --------------------------------------------------------------- Mini state-machine graph (fw_mini_graph.py)
MG_WRITE_REVIEW = {
    "nodes": [
        {"name": "write", "op": "append_word", "params": {"field": "draft"}},
        {"name": "review", "op": "check_len_ge", "params": {"field": "draft", "min": 3, "setField": "ok"}},
    ],
    "entry": "write",
    "edges": {"write": "review"},
    "conditional": {"review": {"op": "truthy", "condField": "ok", "trueTarget": "__end__", "falseTarget": "write"}},
}
MG_STRAIGHT_LINE = {
    "nodes": [
        {"name": "a", "op": "set_updates", "params": {"updates": {"x": 1}}},
        {"name": "b", "op": "add_from", "params": {"to": "y", "from": "x", "delta": 1}},
    ],
    "entry": "a",
    "edges": {"a": "b"},
    "conditional": {},
}
MG_INFINITE_LOOP = {
    "nodes": [{"name": "a", "op": "noop", "params": {}}, {"name": "b", "op": "noop", "params": {}}],
    "entry": "a",
    "edges": {"a": "b", "b": "a"},
    "conditional": {},
}
MG_UNKNOWN_NODE = {
    "nodes": [{"name": "a", "op": "noop", "params": {}}],
    "entry": "a",
    "edges": {"a": "ghost"},
    "conditional": {},
}


def _mg_py_node_fn(op, params):
    """Build a Python node function matching the JS interpreter's op table, so the SAME graph
    spec (as data) drives both Python's MiniGraph and the JS port."""
    if op == "noop":
        return lambda s: {}
    if op == "append_word":
        f = params["field"]
        return lambda s: {f: s.get(f, "") + "word "}
    if op == "check_len_ge":
        f, mn, sf = params["field"], params["min"], params["setField"]
        return lambda s: {sf: len(s.get(f, "").split()) >= mn}
    if op == "set_updates":
        return lambda s: dict(params["updates"])
    if op == "add_from":
        to, frm, delta = params["to"], params["from"], params.get("delta", 0)
        return lambda s: {to: s.get(frm, 0) + delta}
    raise ValueError("unknown op " + op)


def _mg_build_python_graph(mg_spec, MiniGraph):
    g = MiniGraph()
    for n in mg_spec["nodes"]:
        g.add_node(n["name"], _mg_py_node_fn(n["op"], n["params"]))
    g.set_entry(mg_spec["entry"])
    for src, dst in mg_spec["edges"].items():
        g.add_edge(src, dst)
    for src, cond in mg_spec.get("conditional", {}).items():
        if cond["op"] == "truthy":
            cf, tt, ft = cond["condField"], cond["trueTarget"], cond["falseTarget"]
            g.add_conditional_edge(src, lambda s, cf=cf, tt=tt, ft=ft: tt if s[cf] else ft)
        else:
            raise ValueError("unknown condition op " + cond["op"])
    return g


def test_minigraph_run_matches_python():
    mg_mod = sd.load(ROOT_CODE / "05-frameworks" / "code" / "fw_mini_graph.py")
    scenarios = [
        (MG_WRITE_REVIEW, {}, 50),
        (MG_STRAIGHT_LINE, {}, 50),
    ]
    cases, want = [], []
    for spec, init_state, max_steps in scenarios:
        cases.append(["minigraph_run", spec, init_state, max_steps])
        g = _mg_build_python_graph(spec, mg_mod.MiniGraph)
        out = g.run(init_state, max_steps=max_steps)
        want.append({"status": "ok", "state": out})
    check(cases, want, exact=True)

    # Verify the shipped demo() itself matches the preset used for parity (same graph shape).
    demo_out = mg_mod.demo()
    assert demo_out["draft"] == "word word word "
    assert demo_out["ok"] is True
    assert demo_out["_trace"] == ["write", "review", "write", "review", "write", "review"]


def test_minigraph_error_cases_match_python_exception_types():
    mg_mod = sd.load(ROOT_CODE / "05-frameworks" / "code" / "fw_mini_graph.py")
    MiniGraph = mg_mod.MiniGraph

    # max_steps exceeded -> RuntimeError
    g = _mg_build_python_graph(MG_INFINITE_LOOP, MiniGraph)
    with pytest.raises(RuntimeError):
        g.run({}, max_steps=5)
    got = js([["minigraph_run", MG_INFINITE_LOOP, {}, 5]])[0]
    assert got["ok"]["status"] == "error"
    assert got["ok"]["type"] == "RuntimeError"

    # unknown node -> KeyError
    g2 = _mg_build_python_graph(MG_UNKNOWN_NODE, MiniGraph)
    with pytest.raises(KeyError):
        g2.run({}, max_steps=10)
    got2 = js([["minigraph_run", MG_UNKNOWN_NODE, {}, 10]])[0]
    assert got2["ok"]["status"] == "error"
    assert got2["ok"]["type"] == "KeyError"


# --------------------------------------------------------------- ft_lora_params.py
def test_lora_trainable_matches_python():
    lp = sd.load(ROOT_CODE / "10-fine-tuning" / "code" / "ft_lora_params.py")
    m = lp.ToyTransformer()
    target_sets = [["q"], ["q", "v"], ["q", "k", "v", "o"], list(m.module_shapes())]
    ranks = [1, 2, 4, 8, 16, 32, 64]
    cases, want = [], []
    for targets in target_sets:
        for r in ranks:
            cases.append(["lora_trainable", targets, r])
            want.append(m.lora_trainable(targets, r))
    check(cases, want, exact=True)


def test_lora_memory_matches_python():
    lp = sd.load(ROOT_CODE / "10-fine-tuning" / "code" / "ft_lora_params.py")
    m = lp.ToyTransformer()
    total = m.total_params()
    target_sets = [["q"], ["q", "v"], ["q", "k", "v", "o"], list(m.module_shapes())]
    ranks = [1, 4, 8, 16, 64]
    cases, want = [], []
    for targets in target_sets:
        for r in ranks:
            t = m.lora_trainable(targets, r)
            cases.append(["lora_memory", targets, r])
            want.append([lp.full_ft_gb(total), lp.lora_gb(total, t), lp.qlora_gb(total, t)])
    check(cases, want, exact=True)


def test_lora_curves_match_python():
    lp = sd.load(ROOT_CODE / "10-fine-tuning" / "code" / "ft_lora_params.py")
    cases, want = [], []
    for seed in (0, 1, 7):
        for epochs in (5, 8):
            cases.append(["lora_curves", epochs, seed, 2])
            tr, va = lp.simulate_curves(epochs, seed=seed)
            want.append({"train": tr, "val": va, "best_epoch": lp.best_epoch(va), "early_stop_epoch": lp.early_stop_epoch(va, patience=2)})
    check(cases, want, exact=False)  # math.exp/pow can differ in the last bit between CPython and V8


# --------------------------------------------------------------- mm_clip_contrastive.py
def test_clip_similarity_matches_python():
    cl = sd.load(ROOT_CODE / "11-multimodal-ai" / "code" / "mm_clip_contrastive.py")
    cases, want = [], []
    cases.append(["clip_similarity", cl.TOY_IMAGES, cl.TOY_TEXTS])
    want.append(cl.similarity_matrix(cl.TOY_IMAGES, cl.TOY_TEXTS))
    check(cases, want, exact=True)


def test_clip_info_nce_matches_python_at_several_temperatures():
    cl = sd.load(ROOT_CODE / "11-multimodal-ai" / "code" / "mm_clip_contrastive.py")
    sim = cl.similarity_matrix(cl.TOY_IMAGES, cl.TOY_TEXTS)
    cases, want = [], []
    for t in (1.0, 0.5, 0.07, 0.1):
        cases.append(["clip_info_nce", cl.TOY_IMAGES, cl.TOY_TEXTS, t])
        want.append(cl.info_nce(sim, t))
    check(cases, want, exact=False)  # math.exp/log paths


def test_clip_zero_shot_matches_python():
    cl = sd.load(ROOT_CODE / "11-multimodal-ai" / "code" / "mm_clip_contrastive.py")
    cases, want = [], []
    for img in cl.TOY_IMAGES:
        cases.append(["clip_zero_shot", img, cl.TOY_TEXTS])
        pred, scores = cl.zero_shot(img, cl.TOY_TEXTS)
        want.append([pred, scores])
    check(cases, want, exact=False)  # involves l2 normalisation (sqrt)


def test_clip_make_pairs_matches_python_at_several_noise_levels():
    cl = sd.load(ROOT_CODE / "11-multimodal-ai" / "code" / "mm_clip_contrastive.py")
    cases, want = [], []
    for noise in (2.0, 1.0, 0.5, 0.1):
        cases.append(["clip_make_pairs", 3, 8, 3, noise])
        im, tx = cl.make_pairs(3, 8, seed=3, noise=noise)
        want.append([im, tx])
    check(cases, want, exact=False)  # random.gauss uses sqrt/log/cos/sin


def test_clip_make_pairs_and_info_nce_loss_drops_with_less_noise():
    cl = sd.load(ROOT_CODE / "11-multimodal-ai" / "code" / "mm_clip_contrastive.py")
    cases, want = [], []
    for noise in (2.0, 1.0, 0.5, 0.1):
        im, tx = cl.make_pairs(3, 8, seed=3, noise=noise)
        sim = cl.similarity_matrix(im, tx)
        loss = cl.info_nce(sim, 0.1)
        got = js([["clip_make_pairs", 3, 8, 3, noise]])[0]
        assert "ok" in got, got
        js_im, js_tx = got["ok"]
        sim_loss_case = js([["clip_info_nce", js_im, js_tx, 0.1]])[0]
        assert "ok" in sim_loss_case
        assert abs(sim_loss_case["ok"] - loss) < 1e-9
        want.append(loss)
        cases.append(("noise", noise))
    # confirm loss decreases monotonically as noise decreases (the lesson's real finding)
    for i in range(1, len(want)):
        assert want[i] < want[i - 1]


# --------------------------------------------------------------- fa_speculative.py
def test_spec_expected_tokens_matches_python():
    fs = sd.load(ROOT_CODE / "12-frontier-ai" / "code" / "fa_speculative.py")
    cases, want = [], []
    for a in (0.0, 0.3, 0.5, 0.7, 0.9, 0.99, 1.0):
        for k in (1, 2, 4, 8, 16):
            cases.append(["spec_expected", a, k])
            want.append(fs.expected_tokens_per_pass(a, k))
    check(cases, want, exact=True)  # pure +-*/pow of small ints, no exp/log


def test_spec_speedup_matches_python():
    fs = sd.load(ROOT_CODE / "12-frontier-ai" / "code" / "fa_speculative.py")
    cases, want = [], []
    for a in (0.3, 0.5, 0.7, 0.9):
        for k in (1, 2, 4, 8, 16):
            for draft_cost in (0.05, 0.1, 0.25, 0.4):
                cases.append(["spec_speedup", a, k, draft_cost])
                want.append(fs.speedup(a, k, draft_cost))
    check(cases, want, exact=True)


def test_spec_best_k_matches_python():
    fs = sd.load(ROOT_CODE / "12-frontier-ai" / "code" / "fa_speculative.py")
    cases, want = [], []
    for a in (0.3, 0.5, 0.7, 0.9, 0.99):
        for draft_cost in (0.05, 0.1, 0.25, 0.4):
            cases.append(["spec_best_k", a, draft_cost, 16])
            want.append(fs.best_k(a, draft_cost, kmax=16))
    check(cases, want, exact=True)


def test_spec_simulate_matches_python_exact_seeded_walk():
    fs = sd.load(ROOT_CODE / "12-frontier-ai" / "code" / "fa_speculative.py")
    cases, want = [], []
    for a in (0.3, 0.5, 0.7, 0.9):
        for k in (1, 4, 8):
            for seed in (0, 1, 7):
                cases.append(["spec_simulate", a, k, 1000, seed])
                want.append(fs.simulate(a, k, 1000, seed=seed))
    check(cases, want, exact=True)  # deterministic seeded random walk, no exp/log


def test_spec_simulate_averages_to_expected_tokens():
    fs = sd.load(ROOT_CODE / "12-frontier-ai" / "code" / "fa_speculative.py")
    for a in (0.5, 0.7, 0.9):
        got = js([["spec_simulate", a, 4, 2000, 0]])[0]["ok"]
        want = fs.expected_tokens_per_pass(a, 4)
        assert abs(got - want) < 0.1


# --------------------------------------------------------------- Agent budgets & loop detection (ae_budget.py)
def _ab_budget_args(max_steps=20, max_tokens=50_000, max_dollars=1.00):
    """{max_steps, max_tokens, max_dollars} -> the JS side's budgetArgs object (camelCase keys)."""
    return {"maxSteps": max_steps, "maxTokens": max_tokens, "maxDollars": max_dollars}


def test_agent_budget_run_matches_python_shipped_scenarios():
    ab = sd.load(ROOT_CODE / "13-agent-engineering" / "code" / "ae_budget.py")
    same = [("search", {"q": "refund policy"}, 1500, 0.01)] * 30
    pp = [("read", {"f": "a"}, 1500, 0.01), ("edit", {"f": "a"}, 1500, 0.01)] * 15
    varied = [("search", {"q": f"query {i}"}, 1500, 0.01) for i in range(30)]
    pricey = [("big", {"i": i}, 20_000, 0.30) for i in range(10)]
    ok = [("search", {"q": "a"}, 1000, 0.01), ("read", {"f": "a"}, 1000, 0.01), ("answer", {}, 500, 0.01)]

    scenarios = [
        (same, ab.Budget()),
        (pp, ab.Budget()),
        (varied, ab.Budget(max_steps=20)),
        (pricey, ab.Budget()),
        (ok, ab.Budget()),
    ]
    cases, want = [], []
    for script, budget in scenarios:
        args = _ab_budget_args(budget.max_steps, budget.max_tokens, budget.max_dollars)
        cases.append(["agent_budget_run", script, args, 6, 3])
        stop_reason, steps_done = ab.run_agent(script, budget)
        want_entry = {"stop_reason": stop_reason, "steps_done": steps_done}
        want.append(want_entry)
    # Compare stop_reason + steps_done only (exact=True); the JS also returns a richer trace
    # for the lab UI that the Python side does not produce, so only check keys we asked for.
    for case, res, w in zip(cases, js(cases), want):
        assert "ok" in res, f"{case}: JS raised {res.get('err')}"
        got = res["ok"]
        assert got["stop_reason"] == w["stop_reason"], f"{case}: {got['stop_reason']!r} != {w['stop_reason']!r}"
        assert got["steps_done"] == w["steps_done"], f"{case}: {got['steps_done']!r} != {w['steps_done']!r}"

    # Sanity: the real shipped demo (python ae_budget.py) prints exactly these stop reasons.
    assert ab.run_agent(same, ab.Budget()) == ("loop:repeat", 3)
    assert ab.run_agent(pp, ab.Budget()) == ("loop:repeat", 5)
    assert ab.run_agent(varied, ab.Budget(max_steps=20))[0] == "budget:steps"
    assert ab.run_agent(pricey, ab.Budget())[0] == "budget:tokens"
    assert ab.run_agent(ok, ab.Budget()) == ("finished", 3)


def test_agent_budget_run_matches_python_custom_scripts():
    ab = sd.load(ROOT_CODE / "13-agent-engineering" / "code" / "ae_budget.py")
    # Pure-tokens-exceeded case: the 5 shipped scenarios hit a dollar budget via expensive steps,
    # but never isolate a pure tokens-only tripwire (max_steps/max_dollars generous, max_tokens tight).
    tokens_only = [("search", {"q": f"q{i}"}, 10_000, 0.001) for i in range(10)]
    # A script that neither loops, ping-pongs, nor finishes within a tiny step budget alone --
    # three distinct calls repeating a non-alternating, non-identical pattern (A B C A B C ...).
    three_cycle = [("a", {}, 10, 0.001), ("b", {}, 10, 0.001), ("c", {}, 10, 0.001)] * 10

    scenarios = [
        (tokens_only, ab.Budget(max_steps=100, max_tokens=25_000, max_dollars=10.0)),
        (three_cycle, ab.Budget(max_steps=100, max_tokens=100_000, max_dollars=10.0)),
    ]
    cases, want = [], []
    for script, budget in scenarios:
        args = _ab_budget_args(budget.max_steps, budget.max_tokens, budget.max_dollars)
        cases.append(["agent_budget_run", script, args, 6, 3])
        stop_reason, steps_done = ab.run_agent(script, budget)
        want.append({"stop_reason": stop_reason, "steps_done": steps_done})
    for case, res, w in zip(cases, js(cases), want):
        assert "ok" in res, f"{case}: JS raised {res.get('err')}"
        got = res["ok"]
        assert got["stop_reason"] == w["stop_reason"], f"{case}: {got['stop_reason']!r} != {w['stop_reason']!r}"
        assert got["steps_done"] == w["steps_done"], f"{case}: {got['steps_done']!r} != {w['steps_done']!r}"

    assert ab.run_agent(tokens_only, ab.Budget(max_steps=100, max_tokens=25_000, max_dollars=10.0))[0] == "budget:tokens"


# --------------------------------------------------------------- Task queue simulation (prod_task_queue_sim.py)
def _tq_task(name, fail_times=0, max_retries=2):
    return {"name": name, "failTimes": fail_times, "maxRetries": max_retries}


def test_taskqueue_sim_matches_python_scenarios():
    tq = sd.load(ROOT_CODE / "07-production-ai" / "code" / "prod_task_queue_sim.py")

    scenarios = [
        # succeeds immediately
        ([tq.ScriptedTask("a", fail_times=0, max_retries=2)], 1),
        # fails twice then succeeds (within max_retries)
        ([tq.ScriptedTask("flaky", fail_times=2, max_retries=2)], 1),
        # exhausts retries, lands in dead-letter
        ([tq.ScriptedTask("bad", fail_times=5, max_retries=2)], 1),
        # multi-worker interleaved: mix of immediate success, retry-then-success, dead-letter
        ([
            tq.ScriptedTask("t1", fail_times=0, max_retries=2),
            tq.ScriptedTask("t2", fail_times=1, max_retries=2),
            tq.ScriptedTask("t3", fail_times=0, max_retries=2),
            tq.ScriptedTask("t4", fail_times=5, max_retries=1),
        ], 2),
        # three workers, more tasks than workers
        ([
            tq.ScriptedTask("w1", fail_times=0, max_retries=2),
            tq.ScriptedTask("w2", fail_times=1, max_retries=3),
            tq.ScriptedTask("w3", fail_times=3, max_retries=2),
            tq.ScriptedTask("w4", fail_times=0, max_retries=2),
            tq.ScriptedTask("w5", fail_times=2, max_retries=1),
        ], 3),
    ]
    cases, want = [], []
    for tasks, n_workers in scenarios:
        js_tasks = [_tq_task(t.name, t.fail_times, t.max_retries) for t in tasks]
        cases.append(["taskqueue_sim_run", js_tasks, n_workers, 1000])
        sim = tq.TaskQueueSim(tasks, n_workers=n_workers)
        sim.run_to_completion()
        want.append({
            "completed": [list(x) for x in sim.completed],
            "dead_letters": [list(x) for x in sim.dead_letters],
            "ticks": sim.tick_no,
        })
    check(cases, want, exact=True)


def test_taskqueue_sim_demo_matches_real_run():
    tq = sd.load(ROOT_CODE / "07-production-ai" / "code" / "prod_task_queue_sim.py")
    sim = tq.TaskQueueSim([
        tq.ScriptedTask("embed:hello", fail_times=0, max_retries=2),
        tq.ScriptedTask("embed:bad", fail_times=5, max_retries=2),
        tq.ScriptedTask("embed:flaky", fail_times=2, max_retries=2),
        tq.ScriptedTask("embed:world", fail_times=0, max_retries=2),
    ], n_workers=2)
    sim.run_to_completion()
    # Pins the exact real output printed by `python3 prod_task_queue_sim.py`.
    assert sim.completed == [(1, "embed:hello", 1), (4, "embed:world", 1), (3, "embed:flaky", 3)]
    assert sim.dead_letters == [(2, "embed:bad", 3)]
    assert sim.tick_no == 4


# --------------------------------------------------------------- Observability (prod_observability.py)
def test_obs_percentile_matches_python():
    ob = sd.load(ROOT_CODE / "07-production-ai" / "code" / "prod_observability.py")
    samples = [
        [10.0], [10.0, 20.0, 30.0], [5.0, 5.0, 5.0, 5.0],
        [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0],
        [100.0, 1.0, 50.0, 25.0, 75.0],
    ]
    cases, want = [], []
    for s in samples:
        s_sorted = sorted(s)
        for p in (50, 90, 95, 99, 1, 100):
            cases.append(["obs_percentile", s_sorted, p])
            want.append(ob.percentile(s_sorted, p))
    check(cases, want, exact=True)


def _obs_span(name, latency_ms, input_tokens=0, output_tokens=0, cost=0.0, error=None):
    return {"name": name, "latencyMs": latency_ms, "inputTokens": input_tokens,
            "outputTokens": output_tokens, "cost": cost, "error": error}


def test_obs_summary_matches_python_tracer():
    ob = sd.load(ROOT_CODE / "07-production-ai" / "code" / "prod_observability.py")

    def python_summary(spans, name=None):
        # Build Span objects directly (not via the Tracer.span() context manager, which
        # overwrites latency_ms with a real clock reading on exit) so the scripted, illustrative
        # latency/token/cost numbers in each test case are exactly what summary() sees.
        t = ob.Tracer()
        for s in spans:
            span = ob.Span(s["name"])
            span.latency_ms = s["latencyMs"]
            span.input_tokens = s["inputTokens"]
            span.output_tokens = s["outputTokens"]
            span.cost = s["cost"]
            span.error = s["error"]
            t.spans.append(span)
        return t.summary(name)

    scenarios = [
        [_obs_span("llm_call", 120.0, 500, 100, 0.0012)],
        [
            _obs_span("llm_call", 120.0, 500, 100, 0.0012),
            _obs_span("llm_call", 340.0, 800, 220, 0.0028),
            _obs_span("llm_call", 90.0, 400, 60, 0.0009, error="RateLimitError('429')"),
            _obs_span("retrieve", 15.0, 0, 0, 0.0),
            _obs_span("retrieve", 22.0, 0, 0, 0.0),
        ],
        [],
    ]
    cases, want = [], []
    for spans in scenarios:
        for name in (None, "llm_call", "retrieve", "missing"):
            cases.append(["obs_summary", spans, name])
            want.append(python_summary(spans, name))
    check(cases, want, exact=True)


