# LangSmith
> **Level:** Intermediate · **Reading time:** 8 min · **Phase:** 7 — Production AI

**In one line:** LangSmith is a hosted tool from the LangChain team that records every step of an LLM app run so you can debug, evaluate and monitor it.

**Before you start:** [Monitoring](07-monitoring.md). You should know what an LLM call and a RAG pipeline are.

## Explain it like I'm new
Think of a flight recorder. When something odd happens, you replay what the plane did. For an LLM app, odd things are common: a wrong answer, a slow reply, an agent stuck in a loop. Without a record, you guess.

A **trace** is the full record of one request. It is made of **runs** (also called spans): the retrieval step, the prompt, the model call, each tool call. Each run stores inputs, outputs, timing, token counts and errors. You open the trace in a web UI and see exactly what the model was given.

LangSmith also supports **datasets** (saved examples), **evaluations** (score your app on a dataset), prompt management and monitoring dashboards. It works with LangChain and LangGraph, and it can also trace code that does not use them.

**Words to know:**
-

<!-- anim:08-langsmith -->
## Watch it
![LangSmith: Record every step of an LLM run so you can debug and evaluate.](../../assets/anim/08-langsmith.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#08-langsmith).*

## How it works
1. You turn on tracing, usually with environment variables and an API key.
2. As your app runs, each step is sent to LangSmith in the background.
3. You open the trace tree to inspect inputs, outputs, latency and cost.
4. You save bad cases into a dataset.
5. You run evaluations on the dataset after each change.

**A concrete failure mode:** losing trace context across an **async boundary**. LangSmith (and
most tracers) track "which trace is this span part of" using a context variable that is
automatically copied when you `await` something in the same coroutine — but it is **not**
automatically copied into a brand-new task you schedule with something like
`asyncio.create_task()` for fire-and-forget work (a common pattern for "log this request to
analytics without blocking the response"). If that background task calls a traced function
without explicitly passing the parent trace/run id along, the tracer has no context to attach
to and is forced to start a brand-new, disconnected trace. The real-world symptom: you open
what you expect to be one complete trace for a request and a step is simply missing from it —
not errored, not slow, just absent — while it actually happened and shows up elsewhere in your
project as an orphaned trace with no parent. This is one of the most common "why is my trace
incomplete" bugs reported against every tracing SDK, not just LangSmith's. The fix is always
the same: explicitly forward the current trace/run id (or the whole context object) into any
code that runs outside the original call stack — background tasks, thread pools, queued jobs —
instead of relying on it propagating automatically.

```mermaid
flowchart LR
  R[Request] --> A[Your app]
  A --> S1[retrieve]
  A --> S2[LLM call]
  A --> S3[tool call]
  S1 --> T[(LangSmith trace)]
  S2 --> T
  S3 --> T
  T --> UI[Debug, evaluate, monitor]
```

### Worked example
A user asks "refunds" and your app answers wrongly. With tracing on:
1. LangSmith stores one trace for the request, with runs for `retrieve` and `answer` (as in the stdlib sketch below).
2. You open the trace and see `retrieve` returned `['doc about refunds']`, and `answer` built `Based on doc about refunds`.
3. If the retrieved text was wrong, retrieval is at fault. If it was right but the answer was wrong, generation is at fault.
4. You save this failing example into a dataset. After your fix you run an evaluation to check it stays fixed.

The runnable sketch below is a stdlib-only simulation of LangSmith's real trace/run/span
concepts — it is not the real `langsmith` package, there is no API key and nothing is sent over
the network. It models a RAG pipeline as a trace made of nested spans (`retrieve` -> `rerank` ->
`generate`), with a latency and token count per span, plus the query patterns you'd use in the
real UI or SDK: filter spans by a latency threshold, or find spans that errored. Full source:
[`07-production-ai/code/langsmith_tracer_demo.py`](../code/langsmith_tracer_demo.py), tests in
[`test_langsmith_tracer_demo.py`](../code/test_langsmith_tracer_demo.py).

I ran `python 07-production-ai/code/langsmith_tracer_demo.py`. Real, unedited output:

```text
=== three RAG requests traced ===
trace 1: tokens=120
  {'span_id': 1, 'trace_id': 1, 'name': 'pipeline', 'parent_id': None, 'latency_ms': 0, 'tokens': 0, 'error': None}
  {'span_id': 2, 'trace_id': 1, 'name': 'retrieve', 'parent_id': 1, 'latency_ms': 40, 'tokens': 0, 'error': None}
  {'span_id': 3, 'trace_id': 1, 'name': 'rerank', 'parent_id': 1, 'latency_ms': 15, 'tokens': 0, 'error': None}
  {'span_id': 4, 'trace_id': 1, 'name': 'generate', 'parent_id': 1, 'latency_ms': 180, 'tokens': 120, 'error': None}
trace 2: tokens=60
  {'span_id': 5, 'trace_id': 2, 'name': 'pipeline', 'parent_id': None, 'latency_ms': 0, 'tokens': 0, 'error': None}
  {'span_id': 6, 'trace_id': 2, 'name': 'retrieve', 'parent_id': 5, 'latency_ms': 35, 'tokens': 0, 'error': None}
  {'span_id': 7, 'trace_id': 2, 'name': 'rerank', 'parent_id': 5, 'latency_ms': 10, 'tokens': 0, 'error': None}
  {'span_id': 8, 'trace_id': 2, 'name': 'generate', 'parent_id': 5, 'latency_ms': 90, 'tokens': 60, 'error': None}
trace 3: tokens=0
  {'span_id': 9, 'trace_id': 3, 'name': 'pipeline', 'parent_id': None, 'latency_ms': 0, 'tokens': 0, 'error': None}
  {'span_id': 10, 'trace_id': 3, 'name': 'retrieve', 'parent_id': 9, 'latency_ms': 40, 'tokens': 0, 'error': None}
  {'span_id': 11, 'trace_id': 3, 'name': 'rerank', 'parent_id': 9, 'latency_ms': 12, 'tokens': 0, 'error': None}
  {'span_id': 12, 'trace_id': 3, 'name': 'generate', 'parent_id': 9, 'latency_ms': 250, 'tokens': 0, 'error': 'RateLimitError: 429 from provider'}

=== query: spans over 100ms latency ===
  generate (trace 1): 180ms
  generate (trace 3): 250ms

=== query: failed spans ===
  generate (trace 3): RateLimitError: 429 from provider

=== async-boundary trace-context loss ===
parent trace 4 spans: ['pipeline', 'retrieve', 'generate']
'log_to_analytics' landed in trace 5 instead of trace 4 -- it has no parent_id and shows up as a disconnected trace in the UI.
```

Reading the last block: `log_to_analytics` was meant to be a child span of trace 4 (the same
request that did `retrieve` and `generate`), but because it was scheduled without forwarding the
parent trace id, it was forced to start its own trace (trace 5) with no `parent_id`. In a real
LangSmith project this shows up as a second, unrelated-looking trace in your dashboard instead
of a complete nested trace for the original request — exactly the kind of gap that makes
debugging harder, not easier.

## Code example
The concept in stdlib: a `Tracer` that records spans with a trace id, a parent id, a latency and
a token count, plus query helpers over latency and errors. Real tracers do this and send the
data to a server.

```python
class Span:
    def __init__(self, trace_id, name, parent_id=None):
        self.trace_id, self.name, self.parent_id = trace_id, name, parent_id
        self.latency_ms, self.tokens, self.error = None, 0, None


class Tracer:
    def __init__(self):
        self.spans = []

    def record_span(self, trace_id, name, duration_ms, tokens=0, parent_id=None, error=None):
        span = Span(trace_id, name, parent_id=parent_id)
        span.latency_ms, span.tokens, span.error = duration_ms, tokens, error
        self.spans.append(span)
        return span

    def spans_over_latency(self, threshold_ms):
        return [s for s in self.spans if s.latency_ms > threshold_ms]

    def failed_spans(self):
        return [s for s in self.spans if s.error is not None]
```

### In real projects
Setup details change between versions, so follow the current [LangSmith documentation](https://docs.smith.langchain.com/) and check the exact environment variable names there. In general you need an API key from your LangSmith account, a flag that enables tracing, and an optional project name to group runs. The docs also show how to mark your own functions as traced. Do not copy variable names from old blog posts.

## When to use it / when not to
- Use it when you build with LangChain or LangGraph, or want trace trees and dataset-based evals without building them.
- Consider alternatives if data must stay in your own infrastructure. Check the docs for self-hosting options and your data policy.
- Open-source and vendor-neutral tracing standards exist too. Topic 13 covers the general idea.

## Common mistakes
- Tracing production traffic that contains personal data without a data policy or redaction.
- Never looking at traces until an outage.
- Tracing but not saving failures into a dataset.
- Committing the API key to Git.
- Leaving full tracing on at high volume without checking cost or sampling options.
- Scheduling background work (fire-and-forget tasks) without forwarding the parent trace
  context, producing orphaned, disconnected traces instead of one complete trace tree.

## Recap

**If you remember only three things:**
- A trace is the record of one request, made of runs (steps) with inputs, outputs, timing and errors.
- Look at the trace to see whether retrieval or generation failed, instead of guessing.
- Save failures into a dataset and re-run evaluations after every change.

## Interview questions
**1. What is a trace?**
<details><summary>Answer</summary>The record of one request, made of nested runs (steps) with inputs, outputs, timing and errors.</details>

**2. How does tracing help with a wrong RAG answer?**
<details><summary>Answer</summary>You see which chunks were retrieved and the final prompt. That shows whether retrieval or generation failed.</details>

**3. Why build datasets from production failures?**
<details><summary>Answer</summary>They become regression tests. After each prompt or model change you check that old failures stay fixed.</details>

## Go deeper
- [LangSmith documentation](https://docs.smith.langchain.com/)

**Prev:** [07-monitoring.md](07-monitoring.md) · **Next:** [09-mlflow.md](09-mlflow.md) · **Back to phase:** [Phase 7](../README.md)
