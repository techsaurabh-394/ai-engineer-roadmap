"""A minimal simulation of LangSmith's real trace/run/span concepts, stdlib only.

This is NOT the real LangSmith package (no API key, no network calls, no hosted dashboard).
It models the one real, documented mechanic that makes LLM tracing useful: a single user
request becomes a **trace**, made of nested **spans** (also called runs) for each step
(retrieve -> rerank -> generate), each with a start/end time, a latency, a token-ish count,
and an error flag if it failed. You can then query the collected spans the same way you would
filter LangSmith traces in the UI: by latency threshold, by error status, or by step name.

It also reproduces a real LangSmith failure mode: losing trace context across an async
boundary. If a child span is started in a different async task/coroutine than its parent
without explicitly passing the parent's trace id along, the child gets attached to the wrong
trace (or no trace at all) and the trace tree in the real UI shows a disconnected, orphaned
span instead of a single coherent request.

Run:  python langsmith_tracer_demo.py
"""

import itertools
import time

_span_id_counter = itertools.count(1)


class Span:
    """Stand-in for a LangSmith run/span: one step inside a trace."""

    def __init__(self, trace_id, name, parent_id=None):
        self.span_id = next(_span_id_counter)
        self.trace_id = trace_id
        self.name = name
        self.parent_id = parent_id
        self.start_ms = None
        self.end_ms = None
        self.latency_ms = None
        self.tokens = 0
        self.error = None

    def to_dict(self):
        return {
            "span_id": self.span_id,
            "trace_id": self.trace_id,
            "name": self.name,
            "parent_id": self.parent_id,
            "latency_ms": self.latency_ms,
            "tokens": self.tokens,
            "error": self.error,
        }


class Tracer:
    """Stand-in for a LangSmith client: records spans for one or more traces on a virtual clock."""

    def __init__(self):
        self.spans = []
        self._clock_ms = 0
        self._trace_id_counter = itertools.count(1)

    def new_trace(self):
        return next(self._trace_id_counter)

    def record_span(self, trace_id, name, duration_ms, tokens=0, parent_id=None, error=None):
        """Record one completed span. Uses a virtual clock (no real sleeping)."""
        span = Span(trace_id, name, parent_id=parent_id)
        span.start_ms = self._clock_ms
        self._clock_ms += duration_ms
        span.end_ms = self._clock_ms
        span.latency_ms = duration_ms
        span.tokens = tokens
        span.error = error
        self.spans.append(span)
        return span

    def spans_for_trace(self, trace_id):
        return [s for s in self.spans if s.trace_id == trace_id]

    def spans_over_latency(self, threshold_ms):
        """Mirrors filtering LangSmith traces by 'latency > X' in the UI/SDK."""
        return [s for s in self.spans if s.latency_ms > threshold_ms]

    def failed_spans(self):
        """Mirrors filtering LangSmith traces to only ones with an error."""
        return [s for s in self.spans if s.error is not None]

    def total_tokens_for_trace(self, trace_id):
        return sum(s.tokens for s in self.spans_for_trace(trace_id))


def run_rag_pipeline(tracer, question, retrieve_ms, rerank_ms, generate_ms,
                      generate_tokens, generate_error=None):
    """Simulate a RAG pipeline (retrieve -> rerank -> generate) as one trace, three nested spans."""
    trace_id = tracer.new_trace()
    root = tracer.record_span(trace_id, "pipeline", duration_ms=0, tokens=0)
    tracer.record_span(trace_id, "retrieve", duration_ms=retrieve_ms, tokens=0, parent_id=root.span_id)
    tracer.record_span(trace_id, "rerank", duration_ms=rerank_ms, tokens=0, parent_id=root.span_id)
    tracer.record_span(
        trace_id, "generate", duration_ms=generate_ms, tokens=generate_tokens,
        parent_id=root.span_id, error=generate_error,
    )
    return trace_id


def simulate_lost_context_across_async_boundary(tracer):
    """Reproduce the 'lost trace context across an async boundary' failure mode.

    A correct implementation passes the parent trace/span id explicitly into the background
    task. This simulation shows the broken version: the background task is scheduled without
    being told which trace it belongs to, so it is forced to start its OWN trace instead of
    attaching as a child span of the request that spawned it. The real-world symptom is a
    LangSmith trace tree that looks complete (retrieve + generate) but is missing a step that
    actually happened -- it shows up instead as a disconnected, orphaned trace with no parent.
    """
    # The "request" trace: retrieve + generate, as expected.
    parent_trace_id = tracer.new_trace()
    root = tracer.record_span(parent_trace_id, "pipeline", duration_ms=0)
    tracer.record_span(parent_trace_id, "retrieve", duration_ms=40, parent_id=root.span_id)
    tracer.record_span(parent_trace_id, "generate", duration_ms=120, tokens=80, parent_id=root.span_id)

    # BUG: a background "log to analytics" step is fired via asyncio.create_task() (or an
    # equivalent fire-and-forget scheduling call) WITHOUT forwarding parent_trace_id. Because
    # the tracer reads trace context from a contextvar that isn't copied into the new task,
    # record_span has no trace id to attach to and must mint a brand-new one.
    orphaned_trace_id = tracer.new_trace()
    orphan = tracer.record_span(orphaned_trace_id, "log_to_analytics", duration_ms=5)

    return parent_trace_id, orphaned_trace_id, orphan


if __name__ == "__main__":
    tracer = Tracer()

    print("=== three RAG requests traced ===")
    t1 = run_rag_pipeline(tracer, "refunds", retrieve_ms=40, rerank_ms=15, generate_ms=180, generate_tokens=120)
    t2 = run_rag_pipeline(tracer, "pricing", retrieve_ms=35, rerank_ms=10, generate_ms=90, generate_tokens=60)
    t3 = run_rag_pipeline(
        tracer, "broken query", retrieve_ms=40, rerank_ms=12, generate_ms=250,
        generate_tokens=0, generate_error="RateLimitError: 429 from provider",
    )
    for trace_id in (t1, t2, t3):
        print(f"trace {trace_id}: tokens={tracer.total_tokens_for_trace(trace_id)}")
        for s in tracer.spans_for_trace(trace_id):
            print(f"  {s.to_dict()}")

    print()
    print("=== query: spans over 100ms latency ===")
    for s in tracer.spans_over_latency(100):
        print(f"  {s.name} (trace {s.trace_id}): {s.latency_ms}ms")

    print()
    print("=== query: failed spans ===")
    for s in tracer.failed_spans():
        print(f"  {s.name} (trace {s.trace_id}): {s.error}")

    print()
    print("=== async-boundary trace-context loss ===")
    parent_trace_id, orphaned_trace_id, orphan = simulate_lost_context_across_async_boundary(tracer)
    print(f"parent trace {parent_trace_id} spans: "
          f"{[s.name for s in tracer.spans_for_trace(parent_trace_id)]}")
    print(f"'{orphan.name}' landed in trace {orphaned_trace_id} instead of trace {parent_trace_id} "
          f"-- it has no parent_id and shows up as a disconnected trace in the UI.")
