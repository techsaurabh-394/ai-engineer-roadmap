# LlamaIndex

> **Level:** Beginner · **Reading time:** 10 min · **Phase:** 5 — Frameworks

**In one line:** LlamaIndex is a library focused on connecting your own documents to an LLM: load, split, index, retrieve and answer.

**Before you start:** You should know the basic RAG idea of retrieve-then-answer ([What is RAG](../../01-rag-foundations/topics/01-what-is-rag.md)) and what chunking is ([Chunking](../../01-rag-foundations/topics/04-chunking.md)).

## Explain it like I'm new

Imagine a librarian. You hand over a pile of documents. The librarian files them, and when you ask a question, fetches the right pages and reads them to answer you. LlamaIndex is that librarian, written as code.

It is data-centric. Where LangChain is a general toolbox, LlamaIndex puts the document pipeline first: many loaders, many chunking strategies, many index types, and query engines on top.

**Words to know:**

- **Document** — a raw source (a PDF, a web page) with metadata.
- **Node** — a chunk of a document. (Not the same as a graph node.)
- **Index** — a data structure over nodes. The common one is a vector index.
- **Retriever** — fetches the top-k nodes for a query.
- **Response synthesizer** — builds the prompt from retrieved nodes and calls the LLM.
- **Query engine** — retriever plus synthesizer: question in, answer out.
- **Chat engine** — a query engine with conversation memory.
- **Embed** — turn text into a list of numbers so that similar meanings end up close together ([Embeddings](../../01-rag-foundations/topics/02-embeddings.md)).
- **Top-k** — the k best matches. With `k=1` you keep only the single best one.

<!-- anim:03-llamaindex -->
## Watch it
![LlamaIndex: Connect your documents to an LLM: load, split, index, retrieve, answer.](../../assets/anim/03-llamaindex.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#03-llamaindex).*

## How it works

1. Load documents. Each is raw text plus metadata (source file, page number, and so on).
2. Split into nodes (chunks). A node parser decides where to cut — by sentence, by token count, by markdown heading. The node keeps the parent document's metadata and gets its own id.
3. Embed each node and store the vectors in the index. A `VectorStoreIndex` is built once from a list of documents (`VectorStoreIndex.from_documents(...)`) and can be persisted so you do not re-embed on every run.
4. At query time, embed the question, fetch top-k nodes with a retriever (`index.as_retriever(top_k=...)`).
5. Put the nodes in a prompt and ask the LLM — this is the response synthesizer's job. A retriever plus a synthesizer, wired together, is a query engine (`index.as_query_engine()`): question in, answer out.

```mermaid
flowchart LR
    D[documents] --> N[split into nodes] --> E[embed] --> X[(vector index)]
    Q[question] --> R[retriever] --> X
    R --> S[synthesizer + LLM] --> A[answer]
```

**Mapping:** this is the RAG pipeline from [Phase 1](../../01-rag-foundations/README.md) with each stage named. Advanced options (re-ranking, hybrid search) are in [Phase 2](../../02-advanced-rag/README.md). LlamaIndex's contribution over writing this loop by hand is mostly in steps 1–3: many document loaders (PDF, web, Notion, databases), many node-parsing strategies, and several index types beyond plain vector search (keyword, tree, knowledge-graph indexes), all behind the same `as_query_engine()` interface.

**A concrete failure mode:** retrieval that looks like it worked but silently returned the wrong thing. With real embeddings, a question with no good match in the corpus still returns *some* nearest-neighbour nodes — cosine similarity never returns "nothing," only "closer or further." The crude word-overlap stand-in below makes the same failure visible in an even sharper way: a question like "What is the tallest mountain?" shares the stopwords "is" and "the" with an unrelated geography sentence, scores a nonzero overlap, and gets retrieved as if it were relevant. Real embedding-based retrieval is more semantic than raw word overlap, but it has the same shape of problem — a similarity score above zero is not the same as "this document actually answers the question." That is why production systems set a similarity-score cutoff or ask the LLM to say "I don't know" when the retrieved context clearly does not address the question, rather than trusting that top-k always means "relevant."

### Worked example

The code example below is a runnable, stdlib-only stand-in for LlamaIndex's core classes: `Document` (text + metadata), a `split_into_nodes` function that chunks by sentence (standing in for a real node parser), `VectorStoreIndex` (built via `from_documents`, exposes `as_retriever`/`as_query_engine`), a `Retriever` that scores by shared-word count instead of real embeddings, and a `QueryEngine` combining the retriever with a `ResponseSynthesizer` that assembles a prompt instead of calling an LLM. Full source: [`05-frameworks/code/llamaindex_demo.py`](../code/llamaindex_demo.py), tests in [`test_llamaindex_demo.py`](../code/test_llamaindex_demo.py).

```python
class VectorStoreIndex:
    def __init__(self, nodes):
        self.nodes = nodes

    @classmethod
    def from_documents(cls, documents):
        return cls(split_into_nodes(documents))

    def as_query_engine(self, top_k=2):
        return QueryEngine(Retriever(self.nodes, top_k))


class Retriever:
    def __init__(self, nodes, top_k=2):
        self.nodes, self.top_k = nodes, top_k

    def retrieve(self, query):
        def overlap(text):
            return len(set(query.lower().split()) & set(text.lower().split()))
        scored = sorted(self.nodes, key=lambda n: overlap(n.text), reverse=True)
        return [n for n in scored[: self.top_k] if overlap(n.text) > 0]


class QueryEngine:
    def __init__(self, retriever):
        self.retriever = retriever

    def query(self, question):
        nodes = self.retriever.retrieve(question)
        if not nodes:
            return "No relevant context found for this question."
        context = "\n".join(n.text for n in nodes)
        return f"Context:\n{context}\nQuestion: {question}"
```

(The full file also has `Document`, `Node` and `split_into_nodes` — see the linked source for the complete, runnable version with metadata tracking and chunk ids.)

I ran `python 05-frameworks/code/llamaindex_demo.py` against two sample documents (one about Paris/France, one about the Nile). Real, unedited output:

```text
built 5 nodes from 2 documents
  node geography.txt#0: 'Paris is the capital of France. France is in Western Europe.'
  node geography.txt#1: 'The Eiffel Tower is in Paris.'
  node rivers.txt#0: 'The Nile is a river in Africa.'
  node rivers.txt#1: 'It flows through Egypt and Sudan.'
  node rivers.txt#2: 'It is one of the longest rivers in the world.'

Q: What is the capital of France?
Context:
Paris is the capital of France. France is in Western Europe.
Question: What is the capital of France?

Q: Which river flows through Egypt?
Context:
It flows through Egypt and Sudan.
Question: Which river flows through Egypt?

Q: What is the tallest mountain?
Context:
Paris is the capital of France. France is in Western Europe.
Question: What is the tallest mountain?
```

The first two questions work the way the pipeline is supposed to: the question's content words overlap with the right node's text, that node is retrieved, and the synthesizer wraps it in a prompt. The third question is the failure mode described above, happening for real: "What is the tallest mountain?" has zero *meaningful* overlap with any document, but it shares "is" and "the" with the geography node, so that unrelated node gets retrieved anyway and is handed to the synthesizer as if it were relevant context. A real LLM reading that prompt might notice the mismatch and say "I don't know," but the retrieval step itself gave it bad material to work with — which is exactly why retrieval quality, not just generation quality, needs to be evaluated separately (see "Common mistakes" below).

## Code example

See the full runnable stand-in above and in [`05-frameworks/code/llamaindex_demo.py`](../code/llamaindex_demo.py) (stdlib only, no `llama-index` install or embedding model needed, run with `python llamaindex_demo.py`).

**In real projects** (`pip install llama-index`, needs an API key for the default models):

```python
from llama_index.core import VectorStoreIndex, SimpleDirectoryReader

documents = SimpleDirectoryReader("data").load_data()
index = VectorStoreIndex.from_documents(documents)
query_engine = index.as_query_engine()
print(query_engine.query("What does the report say about revenue?"))
```

Defaults hide the embedding model, chunk size and top-k. Read the docs and set them on purpose.

## When to use it / when not to

- Use it when the main job is question answering over many documents or file types.
- Use it when you want ready loaders and index types without writing them.
- Skip it for a tiny corpus (a few pages fit in one prompt).
- Skip it if you need full control of chunking and ranking and prefer your own 100 lines.

## Common mistakes

- Trusting default chunk size for every document type.
- Not checking which nodes were retrieved before blaming the LLM.
- Re-indexing on every run instead of persisting the index.
- Mixing up "node" here with "node" in graph frameworks.
- Expecting the index to answer questions. The index only finds nodes. The LLM writes the answer from them.

## Recap

If you remember only three things:

- LlamaIndex is built for one job: connect your own documents to an LLM by loading, splitting, indexing, retrieving and answering.
- It gives you ready loaders and index types, so you write less glue code for question answering over many files.
- For a tiny corpus that fits in one prompt, or when you want full control of chunking and ranking, your own short code is simpler.

## Interview questions

1. **What is a query engine?**
   <details><summary>Answer</summary>A retriever plus a response synthesizer. It takes a question, fetches relevant chunks and asks the LLM to answer from them.</details>
2. **LlamaIndex vs LangChain?**
   <details><summary>Answer</summary>LlamaIndex centres on data ingestion and retrieval over documents. LangChain is a broader toolbox for chains and integrations. They overlap and can be combined.</details>
3. **What does "node" mean in LlamaIndex?**
   <details><summary>Answer</summary>A chunk of a document with metadata and relationships, the unit that is embedded and retrieved.</details>

## Go deeper

- https://docs.llamaindex.ai/

**Prev:** [LangGraph](02-langgraph.md) · **Next:** [OpenAI Agents SDK](04-openai-agents-sdk.md) · **Back to phase:** [Phase 5](../README.md)
