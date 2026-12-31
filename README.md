<p align="center">
  <img src="assets/banner.svg" alt="AI Engineer Roadmap by Saurabh Pathak" width="100%"/>
</p>

<h1 align="center">AI Engineer Roadmap</h1>

<p align="center"><b>Learn RAG, LLMs, AI agents, frameworks, MCP and production AI step by step, with runnable code, diagrams and interview questions.</b></p>

<p align="center">
  <a href="https://github.com/techsaurabh-394/ai-engineer-roadmap/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/techsaurabh-394/ai-engineer-roadmap/ci.yml?style=flat&label=CI" alt="CI status"/></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=flat" alt="MIT license"/></a>
  <img src="https://img.shields.io/badge/python-3.10%2B-3776AB?style=flat&logo=python&logoColor=white" alt="Python 3.10 or newer"/>
  <img src="https://img.shields.io/badge/topics-145-2DD4BF?style=flat" alt="145 topics"/>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat" alt="PRs welcome"/></a>
  <a href="https://github.com/techsaurabh-394/ai-engineer-roadmap"><img src="https://img.shields.io/github/stars/techsaurabh-394/ai-engineer-roadmap?style=flat&logo=github&color=6ea8fe" alt="GitHub stars"/></a>
  <a href="https://github.com/techsaurabh-394/ai-engineer-roadmap/commits/main"><img src="https://img.shields.io/github/last-commit/techsaurabh-394/ai-engineer-roadmap?style=flat" alt="Last commit"/></a>
</p>

**145 topics in 12 phases (Phase 0 to 11)**, each explained in plain English with an everyday analogy, a diagram, Python code, 3 interview questions and links to the original papers or official docs. If you know basic Python, you can start today. The demo scripts run offline with no API key.

![The 12 phases from zero to production, with topic counts](assets/learning-path.svg)

## Every lesson is a 3D walk

**Live at [mernstackdev.com/ai-roadmap](https://mernstackdev.com/ai-roadmap/).** Before the full article, every one of the 142 lessons now opens with a step-by-step 3D scene: an everyday picture of the problem, what the idea is, why it is needed, how it works, what goes wrong, a quick check, and what to say in an interview. The full written lesson is unchanged below it, and every link and address stays the same.

- **An infographic for every lesson** — a shareable picture with the steps in full sentences, used as the social-share image and listed in the sitemap.
- **Four guides as real pages, not just Markdown files**: [what AI engineering is](https://mernstackdev.com/ai-roadmap/what-is-ai-engineering/), [how to become an AI engineer](https://mernstackdev.com/ai-roadmap/how-to-become-an-ai-engineer/) (six study plans), [projects](https://mernstackdev.com/ai-roadmap/ai-engineer-projects/), and [interview questions](https://mernstackdev.com/ai-roadmap/ai-engineer-interview-questions/).
- **Quiz cards on the lesson page itself** for every lesson that has checkpoint questions, using the same spaced-repetition scoring as the full [quiz](https://mernstackdev.com/ai-roadmap/quiz/).
- **A free account and dashboard (optional).** Log in with just an email (a 6-digit code, no password) and your lesson, quiz and AI On-Call progress follows you to any device; skip it and progress still saves in your browser as before.

## Play: AI On-Call

<p align="center">
  <a href="https://mernstackdev.com/ai-roadmap/play/"><img src="assets/play/ai-on-call.png" alt="AI On-Call: a terminal, a failing chatbot, and service levels in red" width="100%"/></a>
</p>

A free browser game built on these lessons. You are the on-call AI engineer and something in production just broke: a support bot is giving wrong answers, or an agent burned the budget overnight. You fix it from a terminal — or, in the new 3D hub, with buttons alone, no typing required.

| Command | What it does |
|---|---|
| `logs` | lists the requests that are failing |
| `trace 4812` | follows one request through the pipeline and shows where it went wrong |
| `set chunk_size 400` | stages a change |
| `replay` | tests the staged settings on saved requests |
| `deploy` | ships the fix, once every service level is green |

- **Real failure modes.** Oversized chunks, product codes that meaning-based search cannot find, a temperature that invents numbers, an agent with no stop rule, retry storms, prompts that grow every step.
- **More than one answer.** Each incident has several valid fixes at different costs. Fixing one cause is never enough, and turning every setting up fails on cost.
- **No model, no API key.** Incidents are fixed simulations with teaching numbers (`scripts/site/play/incidents.js`), so the same fix always gives the same score.
- **A guided drill, ten badges, XP and ranks.** Progress is saved in your browser.

**[Play it](https://mernstackdev.com/ai-roadmap/play/)** · [How to add an incident](docs/ai-on-call.md)

## Start in 5 minutes

You need Python 3.10 or newer (CI runs 3.12) and git.

```bash
git clone https://github.com/techsaurabh-394/ai-engineer-roadmap.git
cd ai-engineer-roadmap
python3 -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
pytest -q                                                # all green = ready
python 01-rag-foundations/code/mini_rag.py "Why use multi-stage builds?"
```

The last command runs a complete (tiny) RAG pipeline offline. This is its real output:

```text
[1] (docker.txt) Multi-stage builds compile an application in one stage and copy only the final artifact into a small runtime image. This keeps production images small and reduces the attack surface. Docker Compose describes several services in one YAML file and starts them together.
```

It chunked three sample documents, scored them against your question and printed the best passage with a citation. Set `ANTHROPIC_API_KEY` (and `pip install anthropic`) and Claude writes the answer from the retrieved passages instead. Next, open [00-start-here](00-start-here/README.md), then [topic 1: What is RAG?](01-rag-foundations/topics/01-what-is-rag.md).

## Who is this for?
- **Beginners** who keep hearing "RAG", "agents" and "MCP" and want to finally understand them
- **Developers** moving into AI engineering who want a structured path instead of random tutorials
- **Job seekers** who need to explain these topics in interviews (every topic ends with 3 questions and answers, and there is a separate [interview-prep](08-interview-prep/README.md) folder)

## Pick your path

| You are... | Start here | Then |
|---|---|---|
| Complete beginner | [00 Start here](00-start-here/README.md), then [What is RAG?](01-rag-foundations/topics/01-what-is-rag.md) and Phase 1 in order | Phases 3, 4, 6 |
| Know Python, new to AI | [What is RAG?](01-rag-foundations/topics/01-what-is-rag.md), then [What is an AI Agent?](04-agentic-ai/topics/01-what-is-an-ai-agent.md) | Phases 2, 5, 6, 7 |
| Building a RAG app now | [What is RAG?](01-rag-foundations/topics/01-what-is-rag.md), then [Reranking](02-advanced-rag/topics/01-reranking.md) | Phase 7 |
| Building agents or MCP servers | [What is an AI Agent?](04-agentic-ai/topics/01-what-is-an-ai-agent.md), then [Model Context Protocol](06-mcp/topics/01-model-context-protocol.md) | Phases 5, 7 |
| Interview in a week | [08 Interview prep](08-interview-prep/README.md) | The "Interview questions" at the end of each topic |

**Not sure where to start?** Read [What is AI engineering?](docs/what-is-ai-engineering.md) (5 minutes, no code), then pick a day-by-day plan in [Learning paths](docs/learning-paths.md) (RAG app, agents and MCP, the full 8 weeks, or interview week). When you finish a phase, test yourself with [Practice](docs/practice.md).

New to the whole thing? Read [How to study this repo](docs/how-to-study.md) and keep the [glossary](docs/glossary.md) open.

## See it move

Hard ideas are easier to follow when you can watch them. This animation plays on a loop: a question travels through a RAG pipeline, one step at a time.

![Animated RAG pipeline: documents, chunks, vectors, store, retrieve, generate](assets/anim/rag-flow.svg)

**Live at [mernstackdev.com/ai-roadmap](https://mernstackdev.com/ai-roadmap/)** (interactive lessons, labs and quizzes). Press **Ctrl/Cmd + K** to jump to any lesson, or open **[All topics](https://mernstackdev.com/ai-roadmap/#topics)** to filter all 145 lessons by phase, level and status.

**An animation for every one of the 145 topics** (142 animations; a few topics share one). Open the **[interactive viewer](https://mernstackdev.com/ai-roadmap/)** to step through them with Previous, Play and Next, search by name, or jump straight to a topic. The same animations are in the [animation gallery](docs/animations.md) and in the **Watch it** block at the top of each topic page.

**Read it, not just watch it:** every lesson on the [interactive viewer](https://mernstackdev.com/ai-roadmap/) now shows the full topic text under the animation: what it is, how it works, the formulas, worked examples with numbers, diagrams, code you can copy, and the interview questions.

**Test yourself:** the [interactive quizzes](https://mernstackdev.com/ai-roadmap/quiz/) turn the 161 checkpoint questions of all twelve phases into flash cards. Think of your own answer, reveal the real one, mark "I knew it" or "Not yet", and review the ones you missed. Your progress stays in your browser only.

## The big picture

How the pieces fit together (the number is the phase that teaches it):

![A user question goes to the agent loop, which uses RAG for facts and MCP tools for actions, both feeding the LLM. Frameworks wire it together and production runs it.](assets/big-picture.svg)

The three core ideas, in more detail:

<table>
<tr>
<td width="33%"><b>RAG</b><br/>Give the model your documents and make it cite them.<br/><img src="assets/rag-pipeline.svg" alt="RAG pipeline: documents, chunks, embeddings, index, retrieve, LLM answer with citations"/></td>
<td width="33%"><b>Agents</b><br/>Let the model choose tools in a loop, with limits.<br/><img src="assets/agent-loop.svg" alt="Agent loop: think, act, observe, decide"/></td>
<td width="33%"><b>MCP</b><br/>One standard way to connect AI apps to tools.<br/><img src="assets/mcp-architecture.svg" alt="MCP architecture: host app with client, MCP servers, local data and APIs"/></td>
</tr>
</table>

More diagrams: [RAG end to end](assets/rag-end-to-end.svg) · [workflow or agent?](assets/agent-vs-workflow.svg) · [interview in a week](assets/interview-roadmap.svg) · [production checklist](assets/production-checklist.svg)

## What you'll need

Every phase works with Python. The scripts in each `code/` folder use only the standard library and run offline. The table shows what the *extra* snippets in the topic pages need if you want to run them too.

| Phase | Demos in `code/` | Extra snippets in topic pages need |
|---|---|---|
| 1 RAG Foundations | Python only, offline | `sentence-transformers`, `chromadb`, `qdrant-client`, `faiss`, `hnswlib`, `numpy`, LangChain packages (each marked with `pip install`) |
| 2 Advanced RAG | Python only, offline | `sentence-transformers` |
| 3 LLM Concepts | Python only, offline | `torch`, `transformers`, plus `openai` or `anthropic` and an API key |
| 4 Agentic AI | Python only, offline (scripted model) | `anthropic` or `openai` with an API key, `langgraph` |
| 5 Frameworks | Python only, offline (from-scratch versions) | `langchain`, `langgraph`, `llama-index`, `dspy`, OpenAI Agents SDK, and API keys for hosted models |
| 6 MCP | Python toy, offline. TypeScript server: **Node.js 18+** (CI uses 22), `npm ci`, `npm run build` | the `mcp` Python package for the snippets |
| 7 Production AI | Python only, offline: small in-process stand-ins, **no Docker, Redis or Kubernetes needed** | `fastapi`, `pydantic`, `redis`, `celery`, `mlflow`, and Docker or Kubernetes to run the Dockerfile and YAML for real |
| 8 Fine-tuning | Python only, offline (toy datasets and made-up numbers, labelled illustrative) | `transformers`, `peft`, `bitsandbytes`, `trl` or `datasets` if you want to run a real fine-tune, plus a GPU for anything beyond a tiny model |
| 9 Multimodal AI | Python only, offline (toy pixel grids and made-up audio features) | `pillow`, `torch`, `transformers` (for vision/audio models), `openai` or `anthropic` with an API key for hosted vision/audio calls |
| 10 Frontier AI Engineering | Python only, offline (simulated clocks and made-up acceptance rates) | `anthropic` or `openai` with an API key to test prompt caching and reasoning calls for real; no extra package to read the lessons |
| 11 Agent Engineering | Python only, offline (simulated agent traces, no real sandbox or network calls) | A real OS-level sandbox (Docker, gVisor, or similar) only if you want to run the sandboxing ideas against real commands, not just the demo |

An API key is never required. `mini_rag.py` and `agent.py` can use Claude when `ANTHROPIC_API_KEY` is set, and fall back to an offline mode otherwise.

## The full checklist

Legend: 🟢 beginner · 🟡 intermediate · 🔴 advanced.

**Progress.** Fork the repo, tick the boxes as you learn (edit this file on GitHub or locally) and update the **Done** column. The totals below are the number of topics in each phase.

| Phase | Topics | 🟢 | 🟡 | 🔴 | Done |
|---|---|---|---|---|---|
| 0 ML Foundations | 5 | 3 | 2 | 0 | 0 / 5 |
| 1 RAG Foundations | 20 | 10 | 8 | 2 | 0 / 20 |
| 2 Advanced RAG | 21 | 0 | 10 | 11 | 0 / 21 |
| 3 LLM Concepts | 26 | 7 | 14 | 5 | 0 / 26 |
| 4 Agentic AI | 16 | 5 | 8 | 3 | 0 / 16 |
| 5 Frameworks | 9 | 2 | 5 | 2 | 0 / 9 |
| 6 MCP | 7 | 2 | 4 | 1 | 0 / 7 |
| 7 Production AI | 15 | 2 | 12 | 1 | 0 / 15 |
| 8 Fine-tuning | 7 | 1 | 4 | 2 | 0 / 7 |
| 9 Multimodal AI | 7 | 0 | 5 | 2 | 0 / 7 |
| 10 Frontier AI Engineering | 6 | 0 | 2 | 4 | 0 / 6 |
| 11 Agent Engineering | 6 | 0 | 1 | 5 | 0 / 6 |
| **Total** | **145** | **32** | **75** | **38** | **0 / 145** |

### Phase 0 — ML Foundations (optional warm-up)

[📖 Phase overview](00-ml-foundations/README.md) · *Beginner*

- [ ] 🟢 [AI, Machine Learning and Deep Learning](00-ml-foundations/topics/01-ai-ml-deep-learning.md)
- [ ] 🟢 [Loss and Gradient Descent](00-ml-foundations/topics/02-loss-and-gradient-descent.md)
- [ ] 🟢 [Neurons and Forward Propagation](00-ml-foundations/topics/03-neurons-and-forward-propagation.md)
- [ ] 🟡 [Backpropagation](00-ml-foundations/topics/04-backpropagation.md)
- [ ] 🟡 [Overfitting and Regularization](00-ml-foundations/topics/05-overfitting-and-regularization.md)

### Phase 1 — RAG Foundations

[📖 Phase overview](01-rag-foundations/README.md) · *Beginner*

- [ ] 🟢 [What is RAG?](01-rag-foundations/topics/01-what-is-rag.md)
- [ ] 🟢 [Embeddings](01-rag-foundations/topics/02-embeddings.md)
- [ ] 🟢 [Tokenization](01-rag-foundations/topics/03-tokenization.md)
- [ ] 🟢 [Chunking](01-rag-foundations/topics/04-chunking.md)
- [ ] 🟢 [Recursive Chunking](01-rag-foundations/topics/05-recursive-chunking.md)
- [ ] 🟡 [Semantic Chunking](01-rag-foundations/topics/06-semantic-chunking.md)
- [ ] 🟡 [Parent Child Chunking](01-rag-foundations/topics/07-parent-child-chunking.md)
- [ ] 🟢 [Sliding Window Chunking](01-rag-foundations/topics/08-sliding-window-chunking.md)
- [ ] 🟢 [Metadata](01-rag-foundations/topics/09-metadata.md)
- [ ] 🟡 [Vector Databases](01-rag-foundations/topics/10-vector-databases.md)
- [ ] 🟢 [Cosine Similarity](01-rag-foundations/topics/11-cosine-similarity.md)
- [ ] 🟢 [Euclidean Distance](01-rag-foundations/topics/12-euclidean-distance.md)
- [ ] 🟢 [Dot Product](01-rag-foundations/topics/13-dot-product.md)
- [ ] 🔴 [HNSW](01-rag-foundations/topics/14-hnsw.md)
- [ ] 🔴 [IVF Index](01-rag-foundations/topics/15-ivf-index.md)
- [ ] 🟡 [Hybrid Search](01-rag-foundations/topics/16-hybrid-search.md)
- [ ] 🟡 [BM25](01-rag-foundations/topics/17-bm25.md)
- [ ] 🟡 [Sparse Retrieval](01-rag-foundations/topics/18-sparse-retrieval.md)
- [ ] 🟡 [Dense Retrieval](01-rag-foundations/topics/19-dense-retrieval.md)
- [ ] 🟡 [Metadata Filtering](01-rag-foundations/topics/20-metadata-filtering.md)

### Phase 2 — Advanced RAG

[📖 Phase overview](02-advanced-rag/README.md) · *Intermediate → Advanced*

- [ ] 🟡 [Reranking](02-advanced-rag/topics/01-reranking.md)
- [ ] 🟡 [Cross Encoder](02-advanced-rag/topics/02-cross-encoder.md)
- [ ] 🟡 [Bi Encoder](02-advanced-rag/topics/03-bi-encoder.md)
- [ ] 🟡 [Context Compression](02-advanced-rag/topics/04-context-compression.md)
- [ ] 🟡 [Query Expansion](02-advanced-rag/topics/05-query-expansion.md)
- [ ] 🟡 [Multi Query Retrieval](02-advanced-rag/topics/06-multi-query-retrieval.md)
- [ ] 🔴 [HyDE](02-advanced-rag/topics/07-hyde.md)
- [ ] 🔴 [Step Back Prompting](02-advanced-rag/topics/08-step-back-prompting.md)
- [ ] 🟡 [Self Query Retriever](02-advanced-rag/topics/09-self-query-retriever.md)
- [ ] 🔴 [Multi Vector Retriever](02-advanced-rag/topics/10-multi-vector-retriever.md)
- [ ] 🟡 [Parent Document Retriever](02-advanced-rag/topics/11-parent-document-retriever.md)
- [ ] 🟡 [Ensemble Retrieval](02-advanced-rag/topics/12-ensemble-retrieval.md)
- [ ] 🔴 [Knowledge Graph RAG](02-advanced-rag/topics/13-knowledge-graph-rag.md)
- [ ] 🔴 [GraphRAG](02-advanced-rag/topics/14-graphrag.md)
- [ ] 🔴 [Multi Modal RAG](02-advanced-rag/topics/15-multi-modal-rag.md)
- [ ] 🔴 [SQL RAG](02-advanced-rag/topics/16-sql-rag.md)
- [ ] 🔴 [API RAG](02-advanced-rag/topics/17-api-rag.md)
- [ ] 🟡 [Incremental Indexing](02-advanced-rag/topics/18-incremental-indexing.md)
- [ ] 🔴 [Streaming Retrieval](02-advanced-rag/topics/19-streaming-retrieval.md)
- [ ] 🔴 [RAG Evaluation (RAGAS / DeepEval)](02-advanced-rag/topics/20-rag-evaluation.md)
- [ ] 🔴 [LLM-as-a-Judge](02-advanced-rag/topics/21-llm-as-a-judge.md)

### Phase 3 — LLM Concepts

[📖 Phase overview](03-llm-concepts/README.md) · *Beginner → Advanced*

- [ ] 🟢 [Transformer Architecture](03-llm-concepts/topics/01-transformer-architecture.md)
- [ ] 🟡 [Self Attention](03-llm-concepts/topics/02-self-attention.md)
- [ ] 🟡 [Multi Head Attention](03-llm-concepts/topics/03-multi-head-attention.md)
- [ ] 🟡 [Positional Encoding](03-llm-concepts/topics/04-positional-encoding.md)
- [ ] 🟡 [Decoder Only Models](03-llm-concepts/topics/05-decoder-only-models.md)
- [ ] 🟡 [Encoder Decoder Models](03-llm-concepts/topics/06-encoder-decoder-models.md)
- [ ] 🔴 [KV Cache](03-llm-concepts/topics/07-kv-cache.md)
- [ ] 🟢 [Context Window](03-llm-concepts/topics/08-context-window.md)
- [ ] 🟢 [Temperature](03-llm-concepts/topics/09-temperature.md)
- [ ] 🟢 [Top-k](03-llm-concepts/topics/10-top-k.md)
- [ ] 🟡 [Top-p](03-llm-concepts/topics/11-top-p.md)
- [ ] 🟡 [Beam Search](03-llm-concepts/topics/12-beam-search.md)
- [ ] 🟡 [Hallucination](03-llm-concepts/topics/13-hallucination.md)
- [ ] 🟢 [Prompt Engineering](03-llm-concepts/topics/14-prompt-engineering.md)
- [ ] 🟡 [Fine-Tuning](03-llm-concepts/topics/15-fine-tuning.md)
- [ ] 🟢 [Calling an LLM API](03-llm-concepts/topics/16-calling-an-llm-api.md)
- [ ] 🟡 [Structured Outputs](03-llm-concepts/topics/17-structured-outputs.md)
- [ ] 🟡 [Quantization](03-llm-concepts/topics/18-quantization.md)
- [ ] 🔴 [LoRA and PEFT](03-llm-concepts/topics/19-lora-and-peft.md)
- [ ] 🔴 [Inference Serving and Batching](03-llm-concepts/topics/20-inference-serving-and-batching.md)
- [ ] 🟢 [How an LLM Works End to End](03-llm-concepts/topics/21-how-an-llm-works-end-to-end.md)
- [ ] 🟡 [Q, K and V Explained From Scratch](03-llm-concepts/topics/22-qkv-explained-from-scratch.md)
- [ ] 🟡 [Inside a Transformer Block](03-llm-concepts/topics/23-inside-a-transformer-block.md)
- [ ] 🟡 [How LLMs Are Trained](03-llm-concepts/topics/24-how-llms-are-trained.md)
- [ ] 🔴 [Modern Attention Variants](03-llm-concepts/topics/25-modern-attention-variants.md)
- [ ] 🔴 [Mixture of Experts and Scaling Laws](03-llm-concepts/topics/26-mixture-of-experts-and-scaling-laws.md)

### Phase 4 — Agentic AI

[📖 Phase overview](04-agentic-ai/README.md) · *Intermediate*

- [ ] 🟢 [What is an AI Agent?](04-agentic-ai/topics/01-what-is-an-ai-agent.md)
- [ ] 🟢 [Tool Calling](04-agentic-ai/topics/02-tool-calling.md)
- [ ] 🟢 [Function Calling](04-agentic-ai/topics/03-function-calling.md)
- [ ] 🟡 [ReAct Pattern](04-agentic-ai/topics/04-react-pattern.md)
- [ ] 🟡 [Planning Agents](04-agentic-ai/topics/05-planning-agents.md)
- [ ] 🟡 [Reflection](04-agentic-ai/topics/06-reflection.md)
- [ ] 🟢 [Memory](04-agentic-ai/topics/07-memory.md)
- [ ] 🟢 [Short-term Memory](04-agentic-ai/topics/08-short-term-memory.md)
- [ ] 🟡 [Long-term Memory](04-agentic-ai/topics/09-long-term-memory.md)
- [ ] 🟡 [Semantic Memory](04-agentic-ai/topics/10-semantic-memory.md)
- [ ] 🟡 [Episodic Memory](04-agentic-ai/topics/11-episodic-memory.md)
- [ ] 🟡 [Agent Loops](04-agentic-ai/topics/12-agent-loops.md)
- [ ] 🔴 [Multi-Agent Systems](04-agentic-ai/topics/13-multi-agent-systems.md)
- [ ] 🟡 [Human in the Loop](04-agentic-ai/topics/14-human-in-the-loop.md)
- [ ] 🔴 [Agent Evaluation](04-agentic-ai/topics/15-agent-evaluation.md)
- [ ] 🔴 [Agent Guardrails](04-agentic-ai/topics/16-agent-guardrails.md)

### Phase 5 — Frameworks

[📖 Phase overview](05-frameworks/README.md) · *Intermediate*

- [ ] 🟢 [LangChain](05-frameworks/topics/01-langchain.md)
- [ ] 🟡 [LangGraph](05-frameworks/topics/02-langgraph.md)
- [ ] 🟢 [LlamaIndex](05-frameworks/topics/03-llamaindex.md)
- [ ] 🟡 [OpenAI Agents SDK](05-frameworks/topics/04-openai-agents-sdk.md)
- [ ] 🟡 [CrewAI](05-frameworks/topics/05-crewai.md)
- [ ] 🔴 [AutoGen](05-frameworks/topics/06-autogen.md)
- [ ] 🔴 [DSPy](05-frameworks/topics/07-dspy.md)
- [ ] 🟡 [Haystack](05-frameworks/topics/08-haystack.md)
- [ ] 🟡 [Framework vs raw code](05-frameworks/topics/09-framework-vs-raw-code.md)

### Phase 6 — MCP (Model Context Protocol)

[📖 Phase overview](06-mcp/README.md) · *Intermediate → Advanced*

- [ ] 🟢 [Model Context Protocol](06-mcp/topics/01-model-context-protocol.md)
- [ ] 🟢 [MCP Server](06-mcp/topics/02-mcp-server.md)
- [ ] 🟡 [MCP Client](06-mcp/topics/03-mcp-client.md)
- [ ] 🟡 [MCP Tools](06-mcp/topics/04-mcp-tools.md)
- [ ] 🟡 [MCP Resources](06-mcp/topics/05-mcp-resources.md)
- [ ] 🟡 [MCP Prompts](06-mcp/topics/06-mcp-prompts.md)
- [ ] 🔴 [Build a Custom MCP Server](06-mcp/topics/07-build-a-custom-mcp-server.md)

### Phase 7 — Production AI

[📖 Phase overview](07-production-ai/README.md) · *Advanced*

- [ ] 🟢 [FastAPI for AI](07-production-ai/topics/01-fastapi-for-ai.md)
- [ ] 🟢 [Docker](07-production-ai/topics/02-docker.md)
- [ ] 🟡 [Kubernetes](07-production-ai/topics/03-kubernetes.md)
- [ ] 🟡 [Redis](07-production-ai/topics/04-redis.md)
- [ ] 🟡 [Celery](07-production-ai/topics/05-celery.md)
- [ ] 🟡 [RabbitMQ](07-production-ai/topics/06-rabbitmq.md)
- [ ] 🟡 [Monitoring](07-production-ai/topics/07-monitoring.md)
- [ ] 🟡 [LangSmith](07-production-ai/topics/08-langsmith.md)
- [ ] 🟡 [MLflow](07-production-ai/topics/09-mlflow.md)
- [ ] 🟡 [Prompt Versioning](07-production-ai/topics/10-prompt-versioning.md)
- [ ] 🟡 [AI Security](07-production-ai/topics/11-ai-security.md)
- [ ] 🟡 [Guardrails](07-production-ai/topics/12-guardrails.md)
- [ ] 🟡 [Observability](07-production-ai/topics/13-observability.md)
- [ ] 🟡 [Cost Optimization](07-production-ai/topics/14-cost-optimization.md)
- [ ] 🔴 [Deploy a Production AI Application](07-production-ai/topics/15-deploy-a-production-ai-application.md)

### Phase 8 — Fine-tuning

[📖 Phase overview](10-fine-tuning/README.md) · *Intermediate*

- [ ] 🟢 [Prompting vs RAG vs Fine-Tuning](10-fine-tuning/topics/01-prompting-vs-rag-vs-fine-tuning.md)
- [ ] 🟡 [Supervised and Instruction Tuning](10-fine-tuning/topics/02-supervised-and-instruction-tuning.md)
- [ ] 🟡 [Dataset Preparation](10-fine-tuning/topics/03-dataset-preparation.md)
- [ ] 🟡 [LoRA in Depth](10-fine-tuning/topics/04-lora-in-depth.md)
- [ ] 🔴 [QLoRA and Quantized Training](10-fine-tuning/topics/05-qlora-and-quantized-training.md)
- [ ] 🟡 [Training Pipelines and Hyperparameters](10-fine-tuning/topics/06-training-pipelines-and-hyperparameters.md)
- [ ] 🔴 [Evaluating Fine-Tuned Models](10-fine-tuning/topics/07-evaluating-fine-tuned-models.md)

### Phase 9 — Multimodal AI

[📖 Phase overview](11-multimodal-ai/README.md) · *Intermediate*

- [ ] 🟡 [Vision Language Models](11-multimodal-ai/topics/01-vision-language-models.md)
- [ ] 🟡 [How Models See Images](11-multimodal-ai/topics/02-how-models-see-images.md)
- [ ] 🟡 [Audio and Speech to Text](11-multimodal-ai/topics/03-audio-and-speech-to-text.md)
- [ ] 🟡 [Text to Speech](11-multimodal-ai/topics/04-text-to-speech.md)
- [ ] 🔴 [Video Understanding](11-multimodal-ai/topics/05-video-understanding.md)
- [ ] 🟡 [Multimodal Embeddings and CLIP](11-multimodal-ai/topics/06-multimodal-embeddings-and-clip.md)
- [ ] 🔴 [Multimodal RAG](11-multimodal-ai/topics/07-multimodal-rag.md)

### Phase 10 — Frontier AI Engineering

[📖 Phase overview](12-frontier-ai/README.md) · *Advanced*

- [ ] 🔴 [Reasoning Models and Test-Time Compute](12-frontier-ai/topics/01-reasoning-models-and-test-time-compute.md)
- [ ] 🟡 [Context Engineering and Prompt Caching](12-frontier-ai/topics/02-context-engineering-and-prompt-caching.md)
- [ ] 🔴 [Speculative Decoding](12-frontier-ai/topics/03-speculative-decoding.md)
- [ ] 🔴 [Preference Tuning: RLHF and DPO](12-frontier-ai/topics/04-preference-tuning-rlhf-and-dpo.md)
- [ ] 🟡 [Distillation and Synthetic Data](12-frontier-ai/topics/05-distillation-and-synthetic-data.md)
- [ ] 🔴 [Evaluating Generative Models and Benchmarks](12-frontier-ai/topics/06-evaluating-generative-models-and-benchmarks.md)

### Phase 11 — Agent Engineering

[📖 Phase overview](13-agent-engineering/README.md) · *Advanced*

- [ ] 🔴 [Context Compaction for Long-Running Agents](13-agent-engineering/topics/01-context-compaction-for-long-agents.md)
- [ ] 🔴 [Sandboxing Agent Tools](13-agent-engineering/topics/02-sandboxing-agent-tools.md)
- [ ] 🔴 [Evaluating Tool Use and Trajectories](13-agent-engineering/topics/03-evaluating-tool-use-and-trajectories.md)
- [ ] 🔴 [Agent-to-Agent Protocols (A2A)](13-agent-engineering/topics/04-agent-to-agent-protocols-a2a.md)
- [ ] 🔴 [Durable Agent Runs and Idempotency](13-agent-engineering/topics/05-durable-agent-runs-and-idempotency.md)
- [ ] 🟡 [Agent Budgets and Loop Detection](13-agent-engineering/topics/06-agent-budgets-and-loop-detection.md)

## Extras
| Folder | What is inside |
|---|---|
| [08-interview-prep](08-interview-prep/README.md) | 43 curated questions plus 4 system-design prompts, in 5 files |
| [09-projects](09-projects/README.md) | Portfolio project ideas from beginner to advanced |
| [docs/what-is-ai-engineering.md](docs/what-is-ai-engineering.md) | A 5-minute, no-code explanation of the whole field for complete beginners |
| [docs/learning-paths.md](docs/learning-paths.md) | Five day-by-day plans with reading times: RAG app, agents and MCP, all 145 topics in 12 weeks, interview week |
| [docs/practice.md](docs/practice.md) | 61 practice questions with answers: warm-up, calculations, run-the-demo and design scenarios, plus build challenges |
| [Interactive quizzes](https://mernstackdev.com/ai-roadmap/quiz/) | The 161 phase checkpoint questions as flash cards with progress tracking; built from the phase READMEs by `scripts/build_quiz.py` |
| [docs/animations.md](docs/animations.md) | Gallery of all 142 animated explainers, one for every topic; the [interactive viewer](https://mernstackdev.com/ai-roadmap/) adds Previous, Play and Next |
| [docs/how-to-study.md](docs/how-to-study.md) | A study routine: pace, and what to do for each topic |
| [docs/glossary.md](docs/glossary.md) | Plain-English definitions of the key terms |
| `*/code/` | Runnable, tested demos for every phase (see "What you'll need") |

Interview questions in total: **436** at the end of the 145 topic pages (3 each, plus a 4th on AI Security), plus the 43 + 4 in `08-interview-prep`.

## What makes this different
- **Plain English first.** Every term is defined where it first appears.
- **Everything runs.** Demo scripts have tests, and CI runs them on every push.
- **Basic to hard in one place.** From "what is a token" to GraphRAG, Kubernetes and prompt-injection defence.
- **Honest trade-offs.** Each topic says when *not* to use the technique.
- **Primary sources.** Each topic links to the original paper or official docs.

## Repository map
```
ai-engineer-roadmap/
├── 00-start-here/        setup and how to learn
├── 01-rag-foundations/   20 topics + code/
├── 02-advanced-rag/      21 topics + code/
├── 03-llm-concepts/      26 topics + code/
├── 04-agentic-ai/        16 topics + code/
├── 05-frameworks/        9 topics + code/
├── 06-mcp/               7 topics + code/ (incl. a TypeScript MCP server)
├── 07-production-ai/     15 topics + code/
├── 08-interview-prep/    questions and answers
├── 09-projects/          projects to build and share
├── assets/               SVG diagrams
├── docs/                 what is AI engineering, learning paths, practice questions, study guide, glossary
└── .github/workflows/    CI, link check, stale-issue cleanup
```

## Automated checks
Every push and pull request runs the Python tests for all phases, builds the TypeScript MCP example, validates the SVG diagrams and checks that links to local files in Markdown pages are not broken. A separate link-check workflow checks external links; it runs on pull requests that change Markdown and every Monday, and it reports problems without failing the build.

## Contributing
Found a mistake or want a topic added? Read [CONTRIBUTING.md](CONTRIBUTING.md) and open a pull request. Corrections are very welcome. See also the [changelog](CHANGELOG.md).

## Related projects by the author
| Project | What it is |
|---|---|
| [rag-docs-chat](https://github.com/techsaurabh-394/rag-docs-chat) | PDF chat with cited answers and an evaluation script |
| [mcp-notes-server](https://github.com/techsaurabh-394/mcp-notes-server) | MCP server with 6 typed tools, resources and a prompt |
| [claude-skills](https://github.com/techsaurabh-394/claude-skills) | Reusable Claude Skills for SEO/GEO, blogging and MCP |
| [mernstackdev.com](https://mernstackdev.com) | Developer blog on React, Node.js and AI engineering |

If this is useful, a star helps others find it.

---

<p align="center">
  <b>Saurabh Pathak</b> · AI Engineer &amp; Full-Stack Developer<br/>
  <a href="https://github.com/techsaurabh-394">GitHub</a> ·
  <a href="https://www.linkedin.com/in/tech-saurabh/">LinkedIn</a> ·
  <a href="https://mernstackdev.com">Blog</a> ·
  <a href="mailto:saurabhpathak394@gmail.com">saurabhpathak394@gmail.com</a><br/>
  <a href="https://buymeacoffee.com/saurabhdev"><img src="https://img.shields.io/badge/Buy_Me_A_Coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Buy me a coffee"/></a>
</p>
