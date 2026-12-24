import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from langsmith_tracer_demo import (
    Tracer,
    run_rag_pipeline,
    simulate_lost_context_across_async_boundary,
)


def test_run_rag_pipeline_records_four_spans():
    tracer = Tracer()
    trace_id = run_rag_pipeline(tracer, "q", retrieve_ms=10, rerank_ms=5, generate_ms=20, generate_tokens=50)
    spans = tracer.spans_for_trace(trace_id)
    assert [s.name for s in spans] == ["pipeline", "retrieve", "rerank", "generate"]


def test_child_spans_have_parent_id_set():
    tracer = Tracer()
    trace_id = run_rag_pipeline(tracer, "q", retrieve_ms=10, rerank_ms=5, generate_ms=20, generate_tokens=50)
    spans = tracer.spans_for_trace(trace_id)
    root = spans[0]
    for child in spans[1:]:
        assert child.parent_id == root.span_id


def test_total_tokens_for_trace_sums_only_that_trace():
    tracer = Tracer()
    t1 = run_rag_pipeline(tracer, "q1", retrieve_ms=10, rerank_ms=5, generate_ms=20, generate_tokens=50)
    t2 = run_rag_pipeline(tracer, "q2", retrieve_ms=10, rerank_ms=5, generate_ms=20, generate_tokens=30)
    assert tracer.total_tokens_for_trace(t1) == 50
    assert tracer.total_tokens_for_trace(t2) == 30


def test_spans_over_latency_filters_correctly():
    tracer = Tracer()
    run_rag_pipeline(tracer, "q", retrieve_ms=40, rerank_ms=15, generate_ms=180, generate_tokens=120)
    over_100 = tracer.spans_over_latency(100)
    assert len(over_100) == 1
    assert over_100[0].name == "generate"
    assert over_100[0].latency_ms == 180


def test_failed_spans_returns_only_errored_spans():
    tracer = Tracer()
    run_rag_pipeline(tracer, "ok", retrieve_ms=10, rerank_ms=5, generate_ms=20, generate_tokens=50)
    run_rag_pipeline(
        tracer, "bad", retrieve_ms=10, rerank_ms=5, generate_ms=20,
        generate_tokens=0, generate_error="RateLimitError",
    )
    failed = tracer.failed_spans()
    assert len(failed) == 1
    assert failed[0].error == "RateLimitError"
    assert failed[0].name == "generate"


def test_spans_over_latency_returns_empty_when_none_match():
    tracer = Tracer()
    run_rag_pipeline(tracer, "q", retrieve_ms=10, rerank_ms=5, generate_ms=20, generate_tokens=50)
    assert tracer.spans_over_latency(1000) == []


def test_virtual_clock_advances_cumulatively():
    tracer = Tracer()
    s1 = tracer.record_span(1, "a", duration_ms=10)
    s2 = tracer.record_span(1, "b", duration_ms=20)
    assert s1.start_ms == 0 and s1.end_ms == 10
    assert s2.start_ms == 10 and s2.end_ms == 30


def test_lost_context_async_boundary_creates_orphaned_trace():
    tracer = Tracer()
    parent_trace_id, orphaned_trace_id, orphan = simulate_lost_context_across_async_boundary(tracer)
    assert orphaned_trace_id != parent_trace_id
    assert orphan.parent_id is None
    assert orphan.trace_id == orphaned_trace_id
    parent_spans = tracer.spans_for_trace(parent_trace_id)
    assert "log_to_analytics" not in [s.name for s in parent_spans]


def test_new_trace_ids_are_unique_and_increasing():
    tracer = Tracer()
    t1 = tracer.new_trace()
    t2 = tracer.new_trace()
    assert t2 > t1
