import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from starlette.testclient import TestClient

from fastapi_generate_demo import REQUEST_LOG, app


def _client():
    return TestClient(app)


def test_health_endpoint_returns_ok():
    resp = _client().get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_generate_valid_request_returns_200_and_answer():
    resp = _client().post("/generate", json={"question": "What is RAG?", "max_tokens": 50})
    assert resp.status_code == 200
    body = resp.json()
    assert body["max_tokens"] == 50
    assert "What is RAG?" in body["answer"]


def test_generate_defaults_max_tokens_when_omitted():
    resp = _client().post("/generate", json={"question": "hi"})
    assert resp.status_code == 200
    assert resp.json()["max_tokens"] == 300


def test_generate_empty_question_fails_validation_with_422():
    resp = _client().post("/generate", json={"question": ""})
    assert resp.status_code == 422
    assert resp.json()["detail"][0]["loc"] == ["body", "question"]


def test_generate_missing_question_fails_validation_with_422():
    resp = _client().post("/generate", json={})
    assert resp.status_code == 422


def test_generate_max_tokens_too_large_fails_validation():
    resp = _client().post("/generate", json={"question": "hi", "max_tokens": 999999})
    assert resp.status_code == 422
    assert resp.json()["detail"][0]["loc"] == ["body", "max_tokens"]


def test_generate_max_tokens_zero_or_negative_fails_validation():
    resp = _client().post("/generate", json={"question": "hi", "max_tokens": 0})
    assert resp.status_code == 422


def test_background_task_logs_after_response_is_returned():
    before = len(REQUEST_LOG)
    resp = _client().post("/generate", json={"question": "background check", "max_tokens": 10})
    assert resp.status_code == 200
    # TestClient runs the app synchronously including background tasks before returning control,
    # so by the time .post() returns, the background task has already executed.
    assert len(REQUEST_LOG) == before + 1
    assert REQUEST_LOG[-1]["question"] == "background check"


def test_answer_is_deterministic_for_same_input():
    r1 = _client().post("/generate", json={"question": "same", "max_tokens": 10})
    r2 = _client().post("/generate", json={"question": "same", "max_tokens": 10})
    assert r1.json()["answer"] == r2.json()["answer"]
