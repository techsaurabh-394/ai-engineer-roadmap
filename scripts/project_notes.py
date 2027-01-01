"""'From a real project' boxes: what the author's own open-source projects do about a topic.

Every statement here can be checked in the linked lines. The links name a commit, so that the lines stay right.
The evaluation numbers come from running `python -m eval.run_eval` in rag-docs-chat at that commit."""
RAG = "https://github.com/techsaurabh-394/rag-docs-chat/blob/8150390f997043c7ff812e07acba683927d87c94/"
NOTES = "https://github.com/techsaurabh-394/mcp-notes-server/blob/0e4f1ed5e98f1107eb42961bb746750e13f26d47/"
SAFE = "https://github.com/techsaurabh-394/mcp-safe-actions/blob/9c307b93943cc62d5e67f93c7e6a9d999a4a1514/"

# slug: (project, [paragraphs], [(link text, address)])
NOTES_BY_LESSON = {
    "what-is-rag": ("rag-docs-chat", [
        "This app answers questions about uploaded PDFs in about 500 lines of Python. Two small decisions matter more than the model.",
        "First, when the search finds nothing, the app **does not call the model at all**. It says that it found nothing. A model that gets no sources would answer from memory. Second, every source gets a number in the prompt, so the answer can say [1] or [2] and the reader can check the page."],
        [("No sources, no model call", RAG + "app/rag.py#L129-L135"), ("The prompt with numbered sources", RAG + "app/rag.py#L26-L31")]),
    "chunking": ("rag-docs-chat", [
        "The chunks are about 800 characters with 150 characters of overlap. The cut always falls at the end of a sentence, and only a single sentence longer than 800 characters is cut in the middle.",
        "Each page is cut **on its own**, so every chunk knows its page number. That makes \"page 12\" possible in the answer. The price: a sentence that runs over two pages is split."],
        [("The chunker, 64 lines", RAG + "app/chunking.py#L15-L64")]),
    "embeddings": ("rag-docs-chat", [
        "The app has two ways to turn text into vectors. The default needs no download: it counts words and word pairs and puts them into 4,096 slots. The other one is a real embedding model, switched on with one setting.",
        "The default is fast and works offline, but it knows **words, not meaning**. In the project's own test it missed \"Why should webpage markup get a brief freshness window?\", because the text says HTML and cache. This is the gap that a real embedding model is made for."],
        [("Both versions side by side", RAG + "app/embeddings.py#L39-L89"), ("The test", RAG + "eval/run_eval.py")]),
    "cosine-similarity": ("rag-docs-chat", [
        "Here cosine similarity is a single line. All vectors are scaled to length 1 when they are stored, so the cosine is just the dot product, and one matrix multiplication compares the question with every chunk."],
        [("Scale to length 1", RAG + "app/embeddings.py#L60-L63"), ("The comparison", RAG + "app/rag.py#L75-L76")]),
    "bm25": ("rag-docs-chat", [
        "BM25 fits into 61 lines of Python without any library, with the usual values k1 = 1.5 and b = 0.75.",
        "It is a strong start. On the project's 18 test questions, BM25 put the right chunk first in 72% of cases, and the simple word vectors in 67%. This is a small test on 6 chunks, so read it as a hint and not as a ranking."],
        [("BM25 in 61 lines", RAG + "app/bm25.py#L23-L48"), ("The test", RAG + "eval/run_eval.py")]),
    "hybrid-search": ("rag-docs-chat", [
        "Hybrid search is the default in this app: BM25 and vector search each make a list, and the two lists are joined by rank with k = 60.",
        "The project's own test shows something that few articles mention: **hybrid did not beat BM25 alone**. Both had the right chunk first in 72% of 18 questions and in the top three in 89%. The vectors here only count words, so they add little that BM25 does not already know. Hybrid helps when the two searches make different mistakes, so measure it on your own questions."],
        [("Joining the lists", RAG + "app/rag.py#L94-L100"), ("The test", RAG + "eval/run_eval.py")]),
    "vector-databases": ("rag-docs-chat", [
        "This app uses **no vector database**. The chunks are in one JSON file, the vectors are in memory, and every search compares the question with all of them.",
        "For a few hundred pages this is simpler and there is nothing to install. The weak point is visible in the code: each new document builds the whole index again. That is the moment to move to a real vector database, and not earlier."],
        [("The index in memory", RAG + "app/rag.py#L44-L72")]),
    "hallucination": ("rag-docs-chat", [
        "After every answer the app checks each sentence: how many of its important words appear in the source that it names? Below 60% the sentence is marked as unsupported, and the reader sees that.",
        "The code says openly what this check cannot do. \"The token is **not** stored\" uses the same words as \"the token is stored\", so it passes although it says the opposite. It catches invented names and numbers, not twisted facts."],
        [("The check and its limits", RAG + "app/faithfulness.py#L1-L19")]),
    "prompt-engineering": ("rag-docs-chat", [
        "The whole system prompt has four sentences. Use only the numbered sources. Cite every claim with its number. If the answer is not there, say so. Do not use outside knowledge.",
        "Each sentence stops one known mistake, and there is no \"you are a world-class expert\" in it. The third sentence is the one that people forget: without it the model has no allowed way to say \"I don't know\"."],
        [("The full prompt", RAG + "app/rag.py#L26-L31")]),
    "tool-calling": ("mcp-notes-server", [
        "When a tool fails in this server, it does not crash, and it does not return an empty result. It sends back a **readable sentence** with an error mark, such as \"No note with id 3fa2c1d0\".",
        "The model reads that sentence and can correct itself, for example by listing the notes first. The limits are also in the tool description itself: a title has at most 200 characters, and a wrong value is refused before any code runs."],
        [("Errors as readable text", NOTES + "src/index.ts#L12-L20"), ("Limits in the description", NOTES + "src/index.ts#L30-L34")]),
    "model-context-protocol": ("mcp-notes-server", [
        "This server gives an assistant a notebook: eight tools, two resources and one prompt, all stored in one JSON file on your own computer.",
        "It shows how the three parts are used. **Tools** are for actions, such as saving a note. **Resources** are for reading, such as the address `notes://all`. The **prompt** is a ready-made request that the user starts, here \"review my notes\"."],
        [("The whole server", NOTES + "src/index.ts")]),
    "mcp-tools": ("mcp-notes-server", [
        "Each tool carries small labels for the app that uses it. `list_notes` is marked as read-only, and `delete_note` as destructive. A client can then run the first one freely and ask the user before the second.",
        "The labels are only hints. They do not stop anything by themselves, so the server also offers a setting that makes delete wait for a human."],
        [("A read-only tool", NOTES + "src/index.ts#L47-L54"), ("Delete, with and without approval", NOTES + "src/index.ts#L80-L121")]),
    "human-in-the-loop": ("mcp-safe-actions", [
        "This library makes a dangerous tool wait. The first call only describes what would happen and returns a one-time code. The second call must bring that code.",
        "The code works **once**, for five minutes, and only for exactly the same tool and the same values. So an approval to delete `a.txt` cannot be used to delete `b.txt`. If the approval window itself fails, nothing is done."],
        [("How a code is checked", SAFE + "src/store.ts#L65-L77"), ("When the window fails", SAFE + "src/register.ts#L292-L296")]),
    "agent-guardrails": ("mcp-safe-actions", [
        "\"Please ask before you delete\" in a prompt is a wish. In this library the stop is in the code: the tool does nothing until a person agrees.",
        "One detail is easy to get wrong. When the client cannot show an approval window and the strict mode is on, the answer is **no**, and not \"then just do it\". A guard that gives way when something is missing is no guard."],
        [("Blocked when nobody can approve", SAFE + "src/register.ts#L269-L275")]),
}
