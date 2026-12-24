"""A minimal stand-in for LlamaIndex's document-index/query-engine model, stdlib only.

This is NOT the real `llama-index` package (no network, no LLM, no embedding model, no pip
install). It mirrors the real library's documented shape -- `Document`, a node splitter, a
`VectorStoreIndex`-like index, a `Retriever` that fetches top-k nodes, and a query engine that
combines a retriever with a response synthesizer -- closely enough that the "load, split, index,
retrieve, answer" pipeline transfers. The index below scores by word overlap instead of real
vector embeddings, and the synthesizer builds a prompt instead of calling an LLM.

Run:  python llamaindex_demo.py
"""


class Document:
    """Mirrors llama_index.core.Document: raw text plus metadata."""

    def __init__(self, text, metadata=None):
        self.text = text
        self.metadata = metadata or {}


class Node:
    """Mirrors a LlamaIndex Node: one chunk of a Document, not the same as a graph node."""

    def __init__(self, text, doc_metadata, chunk_id):
        self.text = text
        self.metadata = dict(doc_metadata)
        self.chunk_id = chunk_id


def split_into_nodes(documents, max_chars=60):
    """A tiny, deterministic stand-in for LlamaIndex's node parsers (which split by sentence,
    token count, or other strategies). Splits on sentence boundaries, keeping each chunk under
    max_chars where possible."""
    nodes = []
    for doc in documents:
        sentences = [s.strip() + "." for s in doc.text.split(".") if s.strip()]
        chunk, chunk_id = "", 0
        for sentence in sentences:
            if chunk and len(chunk) + len(sentence) > max_chars:
                nodes.append(Node(chunk.strip(), doc.metadata, chunk_id))
                chunk, chunk_id = "", chunk_id + 1
            chunk += " " + sentence
        if chunk.strip():
            nodes.append(Node(chunk.strip(), doc.metadata, chunk_id))
    return nodes


def _overlap_score(query, text):
    """Offline stand-in for cosine similarity between embeddings: shared-word count."""
    return len(set(query.lower().split()) & set(text.lower().split()))


class VectorStoreIndex:
    """Mirrors llama_index.core.VectorStoreIndex: built from nodes, exposes as_query_engine()."""

    def __init__(self, nodes):
        self.nodes = nodes

    @classmethod
    def from_documents(cls, documents):
        return cls(split_into_nodes(documents))

    def as_retriever(self, top_k=2):
        return Retriever(self.nodes, top_k)

    def as_query_engine(self, top_k=2):
        return QueryEngine(self.as_retriever(top_k))


class Retriever:
    """Mirrors a LlamaIndex Retriever: fetches the top-k nodes for a query."""

    def __init__(self, nodes, top_k=2):
        self.nodes = nodes
        self.top_k = top_k

    def retrieve(self, query):
        scored = sorted(self.nodes, key=lambda n: _overlap_score(query, n.text), reverse=True)
        return [n for n in scored[: self.top_k] if _overlap_score(query, n.text) > 0]


class ResponseSynthesizer:
    """Mirrors a LlamaIndex response synthesizer: builds a prompt from nodes and (in real
    projects) calls an LLM. Here it just assembles the prompt — no LLM call."""

    def synthesize(self, query, nodes):
        context = "\n".join(n.text for n in nodes)
        return f"Context:\n{context}\nQuestion: {query}"


class QueryEngine:
    """Mirrors a LlamaIndex query engine: retriever + synthesizer, question in, answer (prompt) out."""

    def __init__(self, retriever, synthesizer=None):
        self.retriever = retriever
        self.synthesizer = synthesizer or ResponseSynthesizer()

    def query(self, question):
        nodes = self.retriever.retrieve(question)
        if not nodes:
            return "No relevant context found for this question."
        return self.synthesizer.synthesize(question, nodes)


DOCS = [
    Document(
        "Paris is the capital of France. France is in Western Europe. "
        "The Eiffel Tower is in Paris.",
        metadata={"source": "geography.txt"},
    ),
    Document(
        "The Nile is a river in Africa. It flows through Egypt and Sudan. "
        "It is one of the longest rivers in the world.",
        metadata={"source": "rivers.txt"},
    ),
]


if __name__ == "__main__":
    index = VectorStoreIndex.from_documents(DOCS)
    print(f"built {len(index.nodes)} nodes from {len(DOCS)} documents")
    for n in index.nodes:
        print(f"  node {n.metadata['source']}#{n.chunk_id}: {n.text!r}")

    engine = index.as_query_engine(top_k=1)
    for question in ["What is the capital of France?", "Which river flows through Egypt?", "What is the tallest mountain?"]:
        print(f"\nQ: {question}")
        print(engine.query(question))
