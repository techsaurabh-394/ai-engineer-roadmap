import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from llamaindex_demo import (
    DOCS,
    Document,
    QueryEngine,
    Retriever,
    VectorStoreIndex,
    split_into_nodes,
)


def test_split_into_nodes_count_and_content():
    index = VectorStoreIndex.from_documents(DOCS)
    assert len(index.nodes) == 5
    assert index.nodes[0].text == "Paris is the capital of France. France is in Western Europe."
    assert index.nodes[0].metadata["source"] == "geography.txt"
    assert index.nodes[0].chunk_id == 0
    assert index.nodes[1].chunk_id == 1


def test_query_engine_capital_of_france():
    engine = VectorStoreIndex.from_documents(DOCS).as_query_engine(top_k=1)
    answer = engine.query("What is the capital of France?")
    assert answer == (
        "Context:\nParis is the capital of France. France is in Western Europe.\n"
        "Question: What is the capital of France?"
    )


def test_query_engine_nile_question():
    engine = VectorStoreIndex.from_documents(DOCS).as_query_engine(top_k=1)
    answer = engine.query("Which river flows through Egypt?")
    assert answer == "Context:\nIt flows through Egypt and Sudan.\nQuestion: Which river flows through Egypt?"


def test_stopword_only_overlap_still_returns_a_wrong_match():
    """Documents real failure mode: keyword-overlap retrieval treats common words like 'is'/'the'
    as a match, so a totally unrelated question can still retrieve a node instead of 'no result'."""
    engine = VectorStoreIndex.from_documents(DOCS).as_query_engine(top_k=1)
    answer = engine.query("What is the tallest mountain?")
    assert answer.startswith("Context:\n")  # it found *something*, wrongly, instead of admitting no match
    assert "mountain" not in answer.split("Question:")[0]  # the retrieved context never mentions mountains


def test_retriever_empty_when_truly_zero_overlap():
    docs = [Document("xyz", metadata={})]
    nodes = split_into_nodes(docs)
    retriever = Retriever(nodes, top_k=1)
    assert retriever.retrieve("completely different content here") == []


def test_query_engine_reports_no_context_when_retriever_empty():
    docs = [Document("xyz", metadata={})]
    engine = QueryEngine(Retriever(split_into_nodes(docs), top_k=1))
    assert engine.query("completely different content here") == "No relevant context found for this question."


def test_top_k_limits_node_count():
    engine_k1 = VectorStoreIndex.from_documents(DOCS).as_query_engine(top_k=1)
    engine_k2 = VectorStoreIndex.from_documents(DOCS).as_query_engine(top_k=2)
    out1 = engine_k1.query("Paris France capital")
    out2 = engine_k2.query("Paris France capital")
    assert out1.count("Context:") == 1
    assert len(out2) >= len(out1)  # k=2 pulls in at least as much context text
