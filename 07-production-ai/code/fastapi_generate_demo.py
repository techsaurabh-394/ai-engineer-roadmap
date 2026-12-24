"""A real, runnable FastAPI demo for LLM-serving patterns: request validation via Pydantic,
a deterministic HTTP round-trip via Starlette's TestClient (no real network, no uvicorn needed),
and a BackgroundTask that runs after the response is already sent to the client.

This uses the REAL `fastapi`, `starlette` and `pydantic` packages -- it is not a simulation.
`pip install fastapi` to run it (also needs `httpx` for TestClient in recent Starlette versions).

Endpoint: POST /generate
  - Validates the request body with a Pydantic model (question: non-empty str, max_tokens: int).
  - Returns a JSON answer immediately.
  - Schedules a BackgroundTask (via Starlette's `BackgroundTask`) that "logs" the request AFTER
    the response has already been returned to the client -- the log line is appended to a
    module-level list, not actually a database, to make it inspectable/testable.

Run:  python fastapi_generate_demo.py
"""

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask
from starlette.testclient import TestClient

app = FastAPI()

# Stands in for a real log sink (a file, a logging service, an analytics queue). A plain list
# makes the "did this run, and when relative to the response" property directly observable.
REQUEST_LOG = []


class GenerateRequest(BaseModel):
    question: str = Field(min_length=1)
    max_tokens: int = Field(default=300, gt=0, le=4096)


class GenerateResponse(BaseModel):
    answer: str
    max_tokens: int


def fake_llm_call(question: str, max_tokens: int) -> str:
    """Stand-in for a real LLM call. Deterministic so the demo output never changes between runs."""
    return f"(fake model, max_tokens={max_tokens}) You asked: {question}"


def log_request_after_response(question: str, answer_len: int) -> None:
    """Runs AFTER the HTTP response has already been sent to the client (BackgroundTask)."""
    REQUEST_LOG.append({"question": question, "answer_len": answer_len})


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/generate", response_model=GenerateResponse)
def generate(req: GenerateRequest):
    answer = fake_llm_call(req.question, req.max_tokens)
    task = BackgroundTask(log_request_after_response, question=req.question, answer_len=len(answer))
    body = GenerateResponse(answer=answer, max_tokens=req.max_tokens)
    # Returning a JSONResponse directly (instead of the plain model) lets us attach the
    # BackgroundTask to the actual response object, which is what makes it run after send.
    return JSONResponse(content=body.model_dump(), background=task)


if __name__ == "__main__":
    client = TestClient(app)

    print("=== POST /generate with a valid body ===")
    resp = client.post("/generate", json={"question": "What is RAG?", "max_tokens": 50})
    print("status:", resp.status_code)
    print("body:", resp.json())
    print("REQUEST_LOG after the response was received:", REQUEST_LOG)

    print()
    print("=== POST /generate with an empty question (fails Pydantic validation) ===")
    resp2 = client.post("/generate", json={"question": ""})
    print("status:", resp2.status_code)
    print("body:", resp2.json())

    print()
    print("=== POST /generate with max_tokens too large (fails Pydantic validation) ===")
    resp3 = client.post("/generate", json={"question": "hi", "max_tokens": 999999})
    print("status:", resp3.status_code)
    print("body:", resp3.json())

    print()
    print("=== GET /health ===")
    resp4 = client.get("/health")
    print("status:", resp4.status_code)
    print("body:", resp4.json())
