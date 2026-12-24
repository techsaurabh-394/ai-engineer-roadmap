import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from autogen_demo import (
    ConversableAgent,
    HumanProxyAgent,
    RoundRobinGroupChat,
    build_coder_reviewer_chat,
    build_human_in_the_loop_chat,
    build_runaway_chat,
    is_termination_msg,
)


def test_coder_reviewer_terminates_on_approved():
    result = build_coder_reviewer_chat().run("write a function")
    texts = [m["text"] for m in result["history"]]
    assert texts == ["write a function", "code v1", "please fix the bug", "code v2", "APPROVED"]
    assert result["stopped_early"] is True
    assert result["turns_used"] == 4


def test_runaway_chat_hits_max_turns_without_terminating():
    result = build_runaway_chat(max_turns=4).run("keep checking until you are sure")
    assert result["stopped_early"] is False
    assert result["turns_used"] == 4
    assert all(m["text"] == "let me check again" for m in result["history"][1:])


def test_human_in_the_loop_scripted_answers_are_consumed_in_order():
    result = build_human_in_the_loop_chat().run("write a function, get human sign-off")
    human_turns = [m["text"] for m in result["history"] if m["sender"] == "human"]
    assert human_turns == ["looks good", "APPROVED"]  # script answer, then the run-out-of-script default


def test_is_termination_msg_default_keyword():
    assert is_termination_msg("all done, APPROVED")
    assert not is_termination_msg("still working")


def test_group_chat_requires_at_least_two_agents():
    solo = ConversableAgent("solo", lambda h: "ok")
    try:
        RoundRobinGroupChat([solo])
        assert False, "expected ValueError"
    except ValueError as e:
        assert "two agents" in str(e)


def test_round_robin_turn_order():
    a = ConversableAgent("a", lambda h: "from a")
    b = ConversableAgent("b", lambda h: "from b")
    chat = RoundRobinGroupChat([a, b], max_turns=3)
    result = chat.run("go")
    senders = [m["sender"] for m in result["history"]]
    assert senders == ["user", "a", "b", "a"]


def test_human_proxy_falls_back_to_approved_after_script_runs_out():
    proxy = HumanProxyAgent("h", scripted_answers=["yes"])
    assert proxy.generate_reply([]) == "yes"
    assert proxy.generate_reply([]) == "APPROVED"
    assert proxy.generate_reply([]) == "APPROVED"
