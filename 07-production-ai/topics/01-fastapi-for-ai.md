# FastAPI for AI
> **Level:** Beginner · **Reading time:** 10 min · **Phase:** 7 — Production AI

**In one line:** FastAPI is a Python web framework that turns your AI function into an HTTP API with automatic input validation and docs.

**Before you start:** [Calling an LLM API](../../03-llm-concepts/topics/16-calling-an-llm-api.md). You should know basic Python functions and dictionaries.

## Explain it like I'm new
Think of a restaurant. The kitchen (your model or RAG pipeline) cooks the food. The waiter (the API) takes orders in a fixed format, passes them to the kitchen, and brings back the plate. Customers never walk into the kitchen.

An **API** (application programming interface) is a doorway that lets other programs call your code over the network. **HTTP** is the protocol they use. A client sends a request to a **route** such as `POST /chat`, and your server sends back a response, usually **JSON** (a plain-text format for data, like `{"answer": "hi"}`).

FastAPI helps with three things. It uses **Pydantic** models to check that incoming data has the right shape. It builds interactive docs at `/docs`. And it supports `async` code, which lets one server handle many slow network calls (like LLM calls) at the same time.

LLM answers can take many seconds. **Streaming** sends the answer in small pieces as the model produces them, so the user sees text right away.

**Words to know:**
-

<!-- anim:01-fastapi-for-ai -->
## Watch it
![FastAPI for AI: Wrap your AI function in a validated HTTP API.](../../assets/anim/01-fastapi-for-ai.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#01-fastapi-for-ai).*

## How it works
1. The client sends `POST /chat` with a JSON body.
2. FastAPI parses the body into a Pydantic model. Bad input gets a `422` error automatically.
3. Your function runs: check cache, retrieve context, call the LLM.
4. FastAPI converts the return value to JSON, or streams chunks.
5. Middleware and logging record latency and errors.

**A concrete failure mode:** a **blocking call inside an `async def` endpoint** stalls the
whole event loop, not just that one request. FastAPI (via Starlette and `asyncio`) runs every
`async def` route on a single event loop thread by default. If that route handler calls a
synchronous, CPU- or IO-bound function directly — a regular `requests.get(...)` instead of an
async HTTP client, a blocking database driver, `time.sleep(...)`, or a slow synchronous
tokenizer call — nothing else can run on that worker while it waits, because the event loop is
cooperatively scheduled and nobody yielded control back to it. The symptom in production is
unmistakable once you've seen it: one slow or stuck request causes *every other concurrent
request on that worker* to stall too, even completely unrelated `/health` checks, and it looks
like your whole service hung rather than one request being slow. The fix is one of: use an
async-native client (`httpx.AsyncClient` instead of `requests`), or if you must call blocking
code, run it in FastAPI's thread pool with `await run_in_threadpool(blocking_fn, ...)` (or
`asyncio.to_thread`), or simply declare the route as plain `def` instead of `async def` —
FastAPI then runs it in a thread pool automatically, trading a little throughput for safety.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as FastAPI
  participant L as LLM / RAG
  C->>A: POST /chat {"question": "..."}
  A->>A: validate with Pydantic
  A->>L: call model
  L-->>A: tokens
  A-->>C: JSON or streamed chunks
```

### Worked example
A client sends `POST /chat` with the body `{"question": "What is RAG?"}`.
1. FastAPI checks the body. `question` is a non-empty string, so it passes.
2. Your function runs and returns an answer.
3. FastAPI replies with status `200` and JSON. In the stdlib sketch below the result is `{'status': 200, 'answer': '(fake model) You asked: What is RAG?'}`.

Now the client sends an empty body `{}`. There is no `question`, so validation fails before any model call. The sketch returns `{'status': 422, 'error': 'question must be a non-empty string'}`. Real FastAPI sends a `422` too, with its own error details. No tokens were spent.

The runnable demo below uses the **real** `fastapi`, `starlette` and `pydantic` packages (not a
simulation) with Starlette's `TestClient`, which drives the app in-process — no `uvicorn`, no
real network socket, fully deterministic. It builds a `/generate` endpoint for an LLM-serving
pattern: Pydantic validates `question` (non-empty) and `max_tokens` (1-4096), the handler
returns an answer immediately, and a `BackgroundTask` logs the request to a list *after* the
response has already gone out to the client. Full source:
[`07-production-ai/code/fastapi_generate_demo.py`](../code/fastapi_generate_demo.py), tests in
[`test_fastapi_generate_demo.py`](../code/test_fastapi_generate_demo.py).

I ran `python 07-production-ai/code/fastapi_generate_demo.py`. Real, unedited output:

```text
=== POST /generate with a valid body ===
status: 200
body: {'answer': '(fake model, max_tokens=50) You asked: What is RAG?', 'max_tokens': 50}
REQUEST_LOG after the response was received: [{'question': 'What is RAG?', 'answer_len': 51}]

=== POST /generate with an empty question (fails Pydantic validation) ===
status: 422
body: {'detail': [{'type': 'string_too_short', 'loc': ['body', 'question'], 'msg': 'String should have at least 1 character', 'input': '', 'ctx': {'min_length': 1}}]}

=== POST /generate with max_tokens too large (fails Pydantic validation) ===
status: 422
body: {'detail': [{'type': 'less_than_equal', 'loc': ['body', 'max_tokens'], 'msg': 'Input should be less than or equal to 4096', 'input': 999999, 'ctx': {'le': 4096}}]}

=== GET /health ===
status: 200
body: {'status': 'ok'}
```

Reading the first block: the test client already received the `200` response with the answer
*before* `REQUEST_LOG` shows the logged entry printed on the next line — but the log entry is
there, proving `BackgroundTask` really did run after the response was constructed, not before.
This is the real mechanism behind "log/notify without making the client wait for it": the
client got their answer at full speed, and the bookkeeping happened afterward on the same
worker, with zero added latency the client could observe.

## Code example
The core idea, stdlib only: validate input, then call a function. This is what FastAPI automates.

```python
def handle_chat(body: dict) -> dict:
    question = body.get("question")
    if not isinstance(question, str) or not question.strip():
        return {"status": 422, "error": "question must be a non-empty string"}
    answer = f"(fake model) You asked: {question}"
    return {"status": 200, "answer": answer}

print(handle_chat({"question": "What is RAG?"}))
print(handle_chat({}))
```

The real demo above, in the same shape as the `/chat` example below:

```python
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

app = FastAPI()
REQUEST_LOG = []


class GenerateRequest(BaseModel):
    question: str = Field(min_length=1)
    max_tokens: int = Field(default=300, gt=0, le=4096)


@app.post("/generate")
def generate(req: GenerateRequest):
    answer = f"(fake model, max_tokens={req.max_tokens}) You asked: {req.question}"
    task = BackgroundTask(REQUEST_LOG.append, {"question": req.question, "answer_len": len(answer)})
    return JSONResponse(content={"answer": answer, "max_tokens": req.max_tokens}, background=task)
```

### In real projects
Install with `pip install fastapi uvicorn`. Run with `uvicorn main:app --reload`.

```python
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

app = FastAPI()


class ChatRequest(BaseModel):
    question: str
    max_tokens: int = 300


class ChatResponse(BaseModel):
    answer: str


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/chat", response_model=ChatResponse)
async def chat(req: ChatRequest):
    answer = await call_llm(req.question, req.max_tokens)  # your function
    return ChatResponse(answer=answer)


async def token_stream(question: str):
    async for token in call_llm_stream(question):  # your async generator
        yield token


@app.post("/chat/stream")
async def chat_stream(req: ChatRequest):
    return StreamingResponse(token_stream(req.question), media_type="text/plain")
```

`call_llm` and `call_llm_stream` are placeholders for your provider's client. Keep API keys in environment variables. See the [FastAPI docs](https://fastapi.tiangolo.com/) for streaming, dependencies and testing.

## When to use it / when not to
- Use it for model-serving APIs, RAG backends and agent endpoints in Python.
- Use `async def` when you await network calls. Use plain `def` for CPU-bound work; FastAPI runs it in a thread pool.
- Do not run heavy model inference inside the request path on a small server. Use a separate worker or a model server.
- For a quick demo UI only, a notebook or Streamlit may be enough.

## Common mistakes
- Calling a blocking function (like a sync HTTP client) inside `async def`. It freezes all other requests.
- No timeout on the LLM call, so requests hang forever.
- No `/health` route, so Docker and Kubernetes cannot check the service.
- Returning raw exception text to users. It can leak internals.
- Loading the model on every request instead of once at startup.

## Recap

**If you remember only three things:**
- FastAPI turns a Python function into an HTTP route and checks input with Pydantic.
- Bad input gets a `422` before you spend any tokens.
- Use `async`, a timeout, a `/health` route and streaming so slow LLM calls do not freeze the server.

## Interview questions
**1. Why use Pydantic models for an LLM API?**
<details><summary>Answer</summary>They validate and document input and output. Bad requests fail early with clear errors, before you spend tokens.</details>

**2. When does streaming help?**
<details><summary>Answer</summary>When answers are long. The user sees the first tokens in about the time-to-first-token instead of waiting for the full answer. Total time stays the same.</details>

**3. What is wrong with a blocking call inside an async route?**
<details><summary>Answer</summary>It blocks the event loop, so every other request waits. Use an async client or run the blocking code in a thread.</details>

## Go deeper
- [FastAPI documentation](https://fastapi.tiangolo.com/)

**Prev:** [Phase 6 — MCP](../../06-mcp/README.md) · **Next:** [02-docker.md](02-docker.md) · **Back to phase:** [Phase 7](../README.md)
