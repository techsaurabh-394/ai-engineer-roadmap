# Haystack

> **Level:** Intermediate · **Reading time:** 10 min · **Phase:** 5 — Frameworks

**In one line:** Haystack, from deepset, builds search and RAG systems as pipelines of components whose inputs and outputs are connected explicitly.

**Before you start:** You should know the RAG pipeline steps ([What is RAG](../../01-rag-foundations/topics/01-what-is-rag.md)) and what a vector database stores ([Vector databases](../../01-rag-foundations/topics/10-vector-databases.md)).

## Explain it like I'm new

Think of plumbing. Each component is a pipe section with a labelled inlet and outlet. You connect the retriever's outlet to the prompt builder's inlet, and the builder's outlet to the generator. Because every connection is named, you can see and check the whole system.

Haystack emphasises production search: document stores, retrievers, rankers and evaluation. Pipelines can also branch and loop.

**Words to know (see the docs for exact class names):**

- **Component** — one step with declared inputs and outputs.
- **Pipeline** — components plus the connections between them.
- **Document store** — where documents and vectors are kept.
- **Retriever** — fetches documents from a store.
- **Ranker** — reorders retrieved documents (re-ranking, Phase 2).
- **Generator** — a component that calls an LLM.
- **Prompt builder** — fills a template with documents and the question.
- **Re-ranking** — a second pass that sorts the retrieved documents again, with a better but slower scorer.
- **Type check** — confirming that what one component outputs is what the next one expects to receive.

<!-- anim:08-haystack -->
## Watch it
![Haystack: Pipelines of components with connected inputs and outputs.](../../assets/anim/08-haystack.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#08-haystack).*

## How it works

1. Create components. Each declares named **input sockets** and **output sockets** (for example a retriever takes a `query` input and produces a `documents` output) plus a `run` function.
2. Add them to a pipeline with `add_component(name, component)`.
3. Connect outputs to inputs with `connect("src.socket", "dst.socket")`. The pipeline checks at connect time that both sockets actually exist and rejects the connection otherwise — this is the "type check" in the words-to-know list above.
4. Run the pipeline by giving inputs to the entry components. The pipeline works out which components can run (everything they depend on has already produced output) and runs them in that order, feeding each connected output into the next component's matching input.

```mermaid
flowchart LR
    Q[query] --> R[retriever] --> K[ranker] --> P[prompt builder] --> G[generator] --> A[answer]
```

**Mapping:** this is the RAG pipeline of [Phase 1](../../01-rag-foundations/README.md) with the re-ranking stage from [Phase 2](../../02-advanced-rag/README.md) as a first-class part. Where a plain Python script for RAG hard-codes "call retrieve, then call prompt, then call generate" in that literal order, Haystack represents the *same* flow as data (components plus named edges) that the pipeline itself schedules — which is what lets you swap the retriever for a different one, or insert a ranker in the middle, without touching the other components' code.

**A concrete failure mode:** a cycle, or a component that never becomes runnable. If you accidentally connect component B's output back into component A when A already feeds B (A → B → A), no component is ever "ready" — everything is waiting on something that is waiting on it. A real pipeline detects this before running (or hangs/errors depending on version); the demo below detects it explicitly and raises `ValueError: pipeline has a cycle or an unreachable component`. The everyday version of this mistake is smaller: connecting a ranker's output back into the retriever "to re-score the original query" by mistake, which creates the same kind of loop with one extra hop.

### Worked example

The code example below is a runnable, stdlib-only stand-in for Haystack's component/pipeline model: a `Component` class with declared input/output socket names (and run-time checks that a call actually received every required input and only produced declared outputs), and a `Pipeline` class that validates connections at `connect()` time and runs components in dependency order via a small topological sort. The retriever below ranks by keyword overlap instead of embeddings, and the generator extracts the most relevant line from the prompt instead of calling an LLM — both are explicit, offline stand-ins, not the real Haystack retriever/generator classes. Full source: [`05-frameworks/code/haystack_demo.py`](../code/haystack_demo.py), tests in [`test_haystack_demo.py`](../code/test_haystack_demo.py).

```python
class Component:
    def __init__(self, name, inputs, outputs, run_fn):
        self.name, self.inputs, self.outputs, self.run_fn = name, set(inputs), set(outputs), run_fn

    def run(self, **kwargs):
        missing = self.inputs - kwargs.keys()
        if missing:
            raise ValueError(f"{self.name}: missing required input(s) {sorted(missing)}")
        return self.run_fn(**kwargs)


class Pipeline:
    def __init__(self):
        self.components, self.edges = {}, []

    def add_component(self, name, component):
        self.components[name] = component

    def connect(self, src, dst):
        src_name, src_socket = src.split(".")
        dst_name, dst_socket = dst.split(".")
        if src_socket not in self.components[src_name].outputs:
            raise ValueError(f"{src_name} has no output socket '{src_socket}'")
        if dst_socket not in self.components[dst_name].inputs:
            raise ValueError(f"{dst_name} has no input socket '{dst_socket}'")
        self.edges.append((src_name, src_socket, dst_name, dst_socket))
```

(The full file also has a `run()` method that does the topological scheduling, plus the retriever, prompt-builder and generator stand-ins used below — see the linked source for the complete, runnable version.)

I ran `python 05-frameworks/code/haystack_demo.py` with the query `"why do cats purr"` over three sample documents. Real, unedited output:

```text
retrieved documents: ['Cats purr when they are content.', 'Cats also purr when they are anxious, not only when happy.']
prompt sent to generator:
Context:
Cats purr when they are content.
Cats also purr when they are anxious, not only when happy.
Question: why do cats purr
generator reply: ['Cats purr when they are content.']
```

Walking through it: the retriever's keyword-overlap scorer ranked `"Cats purr when they are content."` and the anxious-cats sentence above `"Dogs bark to communicate with people."` (zero shared words with the query) and kept the top 2 (`top_k=2`). The `prompt_builder` component received those two documents on its `documents` input socket — fed there automatically because of the `retriever.documents -> prompt_builder.documents` connection — and the original query on a second socket, and joined them into one prompt string. The `generator` then received that whole prompt string on its own `prompt` socket and picked the context line sharing the most words with the question. Notice both retrieved documents mention purring, but only the generator's final step picks a single best line — that two-stage narrowing (broad retrieval, then a sharper pass) is exactly why a re-ranker often sits between retrieval and generation in production Haystack pipelines.

## Code example

See the full runnable stand-in above and in [`05-frameworks/code/haystack_demo.py`](../code/haystack_demo.py) (stdlib only, no `haystack-ai` install needed, run with `python haystack_demo.py`). It wires a 3-component pipeline (retriever → prompt builder → generator) exactly like the worked example above.

**In real projects:** Haystack 2.x uses `Pipeline`, `add_component` and `connect`. Class names and import paths differ by version and integration, so copy from the current tutorials: https://docs.haystack.deepset.ai/

## When to use it / when not to

- Use it for search-heavy production RAG where typed, inspectable pipelines and evaluation matter.
- Use it when you want swappable document stores and retrievers.
- Skip it for a quick prototype with one file of data.
- Skip it if your team already runs a stack you are happy with.

## Common mistakes

- Connecting components with mismatched output and input names.
- Following Haystack 1.x tutorials for a 2.x install.
- Not evaluating retrieval separately from generation.
- Skipping a ranker and sending noisy documents to the LLM.

## Recap

If you remember only three things:

- Haystack builds search and RAG systems as pipelines of components whose inputs and outputs are connected explicitly.
- Its typed, inspectable pipelines and swappable document stores suit search-heavy production RAG, where evaluation matters.
- For a quick prototype on one small file, it is more setup than you need.

## Interview questions

1. **What is a Haystack component?**
   <details><summary>Answer</summary>A step with declared, named inputs and outputs. The pipeline connects them and checks that connections make sense.</details>
2. **Why are named connections useful?**
   <details><summary>Answer</summary>The data flow is explicit and checkable, so you can inspect and debug a pipeline instead of tracing hidden state.</details>
3. **Where does a ranker fit?**
   <details><summary>Answer</summary>After retrieval and before the prompt builder. It reorders candidates so the best few reach the LLM.</details>

## Go deeper

- https://docs.haystack.deepset.ai/

**Prev:** [DSPy](07-dspy.md) · **Next:** [Framework vs raw code](09-framework-vs-raw-code.md) · **Back to phase:** [Phase 5](../README.md)
