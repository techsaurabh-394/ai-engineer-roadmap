import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from haystack_demo import (
    DOCS,
    Component,
    Pipeline,
    build_rag_pipeline,
    make_generator,
    make_prompt_builder,
    make_retriever,
)


def test_full_pipeline_real_output():
    pipeline = build_rag_pipeline()
    query = "why do cats purr"
    result = pipeline.run({"retriever": {"query": query}, "prompt_builder": {"query": query}})
    assert result["retriever"]["documents"] == [
        "Cats purr when they are content.",
        "Cats also purr when they are anxious, not only when happy.",
    ]
    assert result["generator"]["replies"] == ["Cats purr when they are content."]


def test_retriever_ranks_by_keyword_overlap():
    retriever = make_retriever(DOCS, top_k=1)
    out = retriever.run(query="dogs bark")
    assert out == {"documents": ["Dogs bark to communicate with people."]}


def test_prompt_builder_formats_context_and_question():
    builder = make_prompt_builder()
    out = builder.run(documents=["a", "b"], query="q?")
    assert out["prompt"] == "Context:\na\nb\nQuestion: q?"


def test_generator_picks_most_relevant_line():
    gen = make_generator()
    out = gen.run(prompt="Context:\ncats purr\ndogs bark\nQuestion: why do cats purr")
    assert out["replies"] == ["cats purr"]


def test_component_raises_on_missing_input():
    comp = Component("x", inputs=["a"], outputs=["b"], run_fn=lambda a: {"b": a})
    try:
        comp.run()
        assert False, "expected ValueError"
    except ValueError as e:
        assert "missing required input" in str(e)


def test_component_raises_on_undeclared_output():
    comp = Component("x", inputs=["a"], outputs=["b"], run_fn=lambda a: {"c": a})
    try:
        comp.run(a=1)
        assert False, "expected ValueError"
    except ValueError as e:
        assert "undeclared output" in str(e)


def test_pipeline_connect_rejects_unknown_socket():
    pipe = Pipeline()
    pipe.add_component("r", make_retriever(DOCS))
    pipe.add_component("p", make_prompt_builder())
    try:
        pipe.connect("r.nonexistent_socket", "p.documents")
        assert False, "expected ValueError"
    except ValueError as e:
        assert "no output socket" in str(e)


def test_pipeline_detects_cycle():
    pipe = Pipeline()
    pipe.add_component("a", Component("a", inputs=["in_a"], outputs=["out_a"], run_fn=lambda in_a: {"out_a": in_a}))
    pipe.add_component("b", Component("b", inputs=["in_b"], outputs=["out_b"], run_fn=lambda in_b: {"out_b": in_b}))
    pipe.connect("a.out_a", "b.in_b")
    pipe.connect("b.out_b", "a.in_a")
    try:
        pipe.run({})
        assert False, "expected ValueError"
    except ValueError as e:
        assert "cycle" in str(e)


def test_topo_order_runs_dependencies_first():
    pipe = build_rag_pipeline()
    order = pipe._topo_order()
    assert order.index("retriever") < order.index("prompt_builder") < order.index("generator")
