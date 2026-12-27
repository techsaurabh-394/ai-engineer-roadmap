#!/usr/bin/env python3
"""Everything the site's labs show, taken from the repo's own demo code (standard library only).

Nothing here is typed by hand: tables, weights, sample texts and printed output are read from
the modules in <phase>/code/ at build time, so the pages cannot drift away from the demos.

    python scripts/site_data.py        # prints a short summary
"""
import contextlib
import importlib.util
import io
import os
import pathlib
import re
import runpy
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPO = "https://github.com/techsaurabh-394/ai-engineer-roadmap"
P1 = ROOT / "01-rag-foundations" / "code"
P3 = ROOT / "03-llm-concepts" / "code"


# Which lessons each lab sits under. Names are animation names (the #deep-link of a lesson).
LAB_META = {
    "sampling": dict(title="Sampling lab", phase="03", verb="Sliders",
                     blurb="Move temperature, top-k and top-p and watch the next-token odds reshape.",
                     lessons=["temperature", "top-k", "top-p", "12-beam-search"]),
    "attention": dict(title="Attention explorer", phase="03", verb="Hover and toggle",
                      blurb="Pick a word, see which other words it looks at, then open up the Q, K and V numbers behind it.",
                      lessons=["attention", "22-qkv-explained-from-scratch", "03-multi-head-attention"]),
    "toyllm": dict(title="Toy LLM, end to end", phase="03", verb="Build a sentence",
                   blurb="Build a sentence from 8 words and follow it through every stage of a tiny transformer to the next word.",
                   lessons=["llm-flow", "01-transformer-architecture", "05-decoder-only-models"]),
    "ragpipe": dict(title="RAG pipeline lab", phase="01", verb="Ask a question",
                    blurb="Ask a question and click through every stage of a small RAG pipeline: query, embedding, search, rerank, context, answer.",
                    lessons=["rag-flow", "02-embeddings", "02-reranking"]),
    "agent": dict(title="Agent loop lab", phase="04", verb="Step through",
                  blurb="Watch an agent think, call tools, read results and stop. Deny an action, lower the step limit, or break a tool on purpose.",
                  lessons=["agent-loop-anim", "tool-calling-flow", "react-loop", "14-human-in-the-loop", "16-agent-guardrails"]),
    "mcp": dict(title="MCP lab", phase="06", verb="Read the wire",
                blurb="See the exact JSON-RPC messages between an MCP client and server: handshake, tool discovery, calls, resources, prompts, and what errors look like.",
                lessons=["mcp-flow", "02-mcp-server", "03-mcp-client", "04-mcp-tools", "05-mcp-resources", "06-mcp-prompts"]),
    "reqsim": dict(title="Request lifecycle lab", phase="07", verb="Change the traffic",
                   blurb="Replay a stream of requests through a rate limiter, a cache and a model. See hit rate, rejections, latency and spend move.",
                   lessons=["04-redis", "14-cost-optimization", "13-observability", "01-fastapi-for-ai"]),
    "chunking": dict(title="Chunking lab", phase="01", verb="Sliders",
                     blurb="Paste a paragraph, change chunk size and overlap, and see exactly where the cuts land.",
                     lessons=["chunking", "05-recursive-chunking", "06-semantic-chunking", "08-sliding-window-chunking", "07-parent-child-chunking"]),
    "similarity": dict(title="Similarity lab", phase="01", verb="Drag",
                       blurb="Drag two vectors and watch cosine, dot product and distance change, and sometimes disagree.",
                       lessons=["cosine-similarity", "12-euclidean-distance", "13-dot-product", "02-embeddings"]),
    "search": dict(title="Search lab", phase="01", verb="Type a query",
                   blurb="Run one query through keyword search (BM25), a toy vector search and the hybrid of both.",
                   lessons=["hybrid-search-flow", "17-bm25", "18-sparse-retrieval", "19-dense-retrieval", "20-metadata-filtering"]),
    "tokenizer": dict(title="Tokenizer lab", phase="01", verb="Type anything",
                      blurb="Train a tiny BPE tokenizer on a sample corpus and watch it split your own words into tokens, one merge at a time.",
                      lessons=["03-tokenization"]),
    "block": dict(title="Transformer block lab", phase="03", verb="Sliders",
                 blurb="Normalise your own numbers with LayerNorm and RMSNorm, watch a signal vanish or survive through a stack of layers, and see where a block's parameters really live.",
                 lessons=["23-inside-a-transformer-block"]),
    "memory": dict(title="Agent memory lab", phase="04", verb="Try it",
                   blurb="Four kinds of agent memory side by side: a sliding window, keyword search over notes, a log of past episodes, and stable facts by key.",
                   lessons=["07-memory", "08-short-term-memory", "09-long-term-memory", "10-semantic-memory", "11-episodic-memory"]),
    "graphrag": dict(title="Graph RAG lab", phase="02", verb="Click a node",
                     blurb="Click any entity, follow 1 to 3 hops of links, and watch the exact facts a graph-RAG system would paste into the prompt.",
                     lessons=["13-knowledge-graph-rag", "14-graphrag"]),
    "reactloop": dict(title="ReAct loop lab", phase="04", verb="Step through",
                      blurb="Watch Thought, Action and Observation repeat: change the question, break the tool and watch it recover, or lower the step limit and watch it stop.",
                      lessons=["react-loop"]),
    "multiagent": dict(title="Multi-agent orchestration lab", phase="04", verb="Approve or reject",
                       blurb="Watch a planner hand work to a worker and a critic reflection loop, approve or deny the risky step yourself, and set the step guardrail low enough to watch it block the run.",
                       lessons=["13-multi-agent-systems"]),
    "loraexplorer": dict(title="LoRA cost explorer", phase="10", verb="Slide the rank",
                         blurb="Slide the LoRA rank and pick target modules to watch trainable-parameter count and full-FT/LoRA/QLoRA memory bars change live, then switch to the illustrative loss-curve view to see overfitting and early stopping.",
                         lessons=["ft-lora-in-depth"]),
    "minigraph": dict(title="Mini graph lab", phase="05", verb="Step through",
                      blurb="Watch a tiny LangGraph-style state machine walk from node to node: the shipped write/review revision loop, a straight-line pipeline, and a broken router that trips the max_steps safety valve.",
                      lessons=["02-langgraph"]),
    "clipcontrastive": dict(title="CLIP contrastive learning lab", phase="11", verb="Slide the temperature",
                            blurb="Watch a 3x3 image-text cosine-similarity heatmap, slide the InfoNCE temperature to see the loss and softmax row probabilities change, make matched pairs more or less noisy to watch the loss move, and run zero-shot classification on a toy image.",
                            lessons=["mm-multimodal-embeddings-and-clip"]),
    "specdecoding": dict(title="Speculative decoding lab", phase="12", verb="Slide the acceptance rate",
                         blurb="Slide the draft model's acceptance rate, draft length and draft cost to watch the expected tokens per target pass and wall-clock speed-up change live, see which draft length is best right now, and step through one seeded simulated round token by token.",
                         lessons=["fa-speculative-decoding"]),
    "agentbudget": dict(title="Agent budget & loop detector lab", phase="13", verb="Play through",
                        blurb="Replay a scripted sequence of agent tool calls one step at a time and watch step/token/dollar meters fill up against their caps, with a live indicator for repeat-loop and ping-pong detection, until a budget tripwire, a loop detector, or a clean finish stops the run.",
                        lessons=["ae-budgets-loops"]),
    "taskqueueobs": dict(title="Task queue & observability lab", phase="07", verb="Step through",
                         blurb="Step through a deterministic worker-pool simulation and watch tasks retry with backoff or land in a dead-letter list, then switch to an observability view with a scripted trace of spans and a real p50/p95 latency, token and cost summary.",
                         lessons=["05-celery", "06-rabbitmq", "13-observability", "07-monitoring"]),
}


def load(path: pathlib.Path):
    """Import a demo module by file path (the code folders are not packages)."""
    name = "aier_demo_" + path.stem
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def main_globals(path: pathlib.Path) -> dict:
    """Run a demo as a script (its `if __name__ == "__main__"` block) and return its variables."""
    argv = sys.argv
    sys.argv = [str(path)]
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            return runpy.run_path(str(path), run_name="__main__")
    finally:
        sys.argv = argv


def pairs(d: dict) -> list:
    """dict -> [[key, value], ...]: keeps Python's insertion order when it travels as JSON."""
    return [[k, v] for k, v in d.items()]


def labs() -> dict:
    sd, dec = load(P3 / "sampling_demo.py"), load(P3 / "llm_decoding.py")
    qkv, e2e = load(P3 / "llm_qkv.py"), load(P3 / "llm_e2e_walkthrough.py")
    ch, bm, vm = load(P1 / "rag_chunkers.py"), load(P1 / "rag_bm25.py"), load(P1 / "rag_vector_math.py")
    rp = load(P1 / "rag_pipeline.py")
    tk = load(P1 / "rag_tokenizer.py")
    gr = load(ROOT / "02-advanced-rag" / "code" / "adv_graph_rag.py")
    ar = load(ROOT / "04-agentic-ai" / "code" / "agent_react.py")
    att_main = main_globals(P3 / "llm_attention.py")
    vec_main = main_globals(P1 / "rag_vector_math.py")
    e2e_main = main_globals(P3 / "llm_e2e_walkthrough.py")
    tk_merges = tk.train_bpe(tk.CORPUS, 40)
    return {
        "sampling": {"TOKENS": sd.TOKENS, "LOGITS": sd.LOGITS, "src": "03-llm-concepts/code/sampling_demo.py"},
        "decoding": {"NEXT": {k: pairs(v) for k, v in dec.NEXT.items()}, "END": dec.END,
                     "src": "03-llm-concepts/code/llm_decoding.py"},
        "qkv": {"TOKENS": qkv.TOKENS, "X": qkv.X, "W_Q": qkv.W_Q, "W_K": qkv.W_K, "W_V": qkv.W_V,
                "src": "03-llm-concepts/code/llm_qkv.py"},
        "attention": {"x": att_main["x"], "src": "03-llm-concepts/code/llm_attention.py"},
        "toyllm": {"VOCAB": e2e.VOCAB, "EMBEDDING": e2e.EMBEDDING, "W_Q": e2e.W_Q, "W_K": e2e.W_K, "W_V": e2e.W_V,
                   "W_FF": e2e.W_FF, "W_OUT": e2e.W_OUT, "N_BLOCKS": e2e.N_BLOCKS, "D_MODEL": e2e.D_MODEL,
                   "POS_SCALE": e2e.POS_SCALE, "example": e2e_main["text"],
                   "src": "03-llm-concepts/code/llm_e2e_walkthrough.py"},
        "ragpipe": {"DOCS": rp.DOCS, "STOP": sorted(rp.STOP), "src": "01-rag-foundations/code/rag_pipeline.py"},
        "agent": {"src": "04-agentic-ai/code/agent_trace.py"},
        "mcp": {"src": "06-mcp/code/mcp_mini_jsonrpc.py"},
        "reqsim": {"src": "07-production-ai/code/prod_request_sim.py"},
        "chunking": {"SAMPLE": ch.SAMPLE, "src": "01-rag-foundations/code/rag_chunkers.py"},
        "vectors": {"docs": vec_main["docs"], "q": vec_main["q"], "worked": pairs(vm.worked_examples()),
                    "src": "01-rag-foundations/code/rag_vector_math.py"},
        "search": {"DOCS": bm.DOCS, "STOP": sorted(bm.STOP), "src": "01-rag-foundations/code/rag_bm25.py"},
        "tokenizer": {"CORPUS": tk.CORPUS, "SAMPLE_WORDS": tk.SAMPLE_WORDS, "merges": [list(p) for p in tk_merges],
                      "vocab": tk.build_vocab(tk_merges), "END": tk.END, "src": "01-rag-foundations/code/rag_tokenizer.py"},
        "block": {"src": "03-llm-concepts/code/llm_block.py"},
        "memory": {"src": "04-agentic-ai/code/agent_memory.py"},
        "graphrag": {"TRIPLES": [list(t) for t in gr.TRIPLES], "src": "02-advanced-rag/code/adv_graph_rag.py"},
        "reactloop": {"DEMO_SCRIPT": ar.DEMO_SCRIPT, "src": "04-agentic-ai/code/agent_react.py"},
        "multiagent": {"src": "04-agentic-ai/code/agent_multi.py"},
        "minigraph": {"src": "05-frameworks/code/fw_mini_graph.py"},
        "loraexplorer": {"src": "10-fine-tuning/code/ft_lora_params.py"},
        "clipcontrastive": {"src": "11-multimodal-ai/code/mm_clip_contrastive.py"},
        "specdecoding": {"src": "12-frontier-ai/code/fa_speculative.py"},
        "agentbudget": {"src": "13-agent-engineering/code/ae_budget.py"},
        "taskqueueobs": {"src": "07-production-ai/code/prod_task_queue_sim.py"},
    }


# ----------------------------------------------------------------- demo output
def demo_scripts() -> list:
    return sorted(p for p in ROOT.glob("[01][0-9]-*/code/*.py") if not p.name.startswith("test_"))


def _run(path: pathlib.Path):
    env = {k: v for k, v in os.environ.items() if k != "ANTHROPIC_API_KEY"}   # always the offline path
    env["PYTHONHASHSEED"] = "0"
    r = subprocess.run([sys.executable, str(path)], capture_output=True, text=True, timeout=60, env=env, cwd=str(ROOT))
    return r.returncode, r.stdout


def demo_outputs() -> dict:
    """{repo-relative path: stdout} for every demo whose output is the same on two runs.

    A demo that prints timings or random ids is left out: showing one frozen run of it would be misleading.
    """
    out = {}
    for p in demo_scripts():
        (c1, o1), (c2, o2) = _run(p), _run(p)
        if c1 == 0 and c2 == 0 and o1 == o2 and o1.strip():
            out[p.relative_to(ROOT).as_posix()] = o1.rstrip("\n")
    return out


def topic_demos(topic_text: str, phase_dir: str) -> list:
    """Demo scripts a topic page tells the reader to run, in the order they are mentioned."""
    seen = []
    for name in re.findall(r"code/([a-z_0-9]+\.py)", topic_text):
        rel = f"{phase_dir}/code/{name}"
        if not name.startswith("test_") and (ROOT / rel).exists() and rel not in seen:
            seen.append(rel)
    return seen


if __name__ == "__main__":
    d = labs()
    print("labs:", ", ".join(f"{k} ({v['src'].rsplit('/', 1)[1]})" for k, v in d.items()))
    outs = demo_outputs()
    print(f"demo output captured for {len(outs)} of {len(demo_scripts())} scripts")
