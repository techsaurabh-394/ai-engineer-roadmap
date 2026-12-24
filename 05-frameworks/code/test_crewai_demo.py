import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from crewai_demo import Agent, Crew, Task, build_hierarchical_crew, build_sequential_crew


def test_sequential_context_chains_through_tasks():
    result = build_sequential_crew().kickoff()
    assert result["final_output"] == (
        "[editor] did 'polish draft' using: [writer] did 'draft article' using: "
        "[researcher] did 'collect facts' using: nothing (first task)"
    )
    assert [step["role"] for step in result["trace"]] == ["researcher", "writer", "editor"]


def test_sequential_first_task_sees_no_context():
    result = build_sequential_crew().kickoff()
    assert "nothing (first task)" in result["trace"][0]["output"]


def test_hierarchical_manager_delegates_before_each_task():
    result = build_hierarchical_crew().kickoff()
    roles = [step["role"] for step in result["trace"]]
    # manager, researcher, manager, writer, manager (final review)
    assert roles == ["manager", "researcher", "manager", "writer", "manager"]
    assert result["trace"][-1]["task"] == "final review"


def test_hierarchical_requires_a_manager():
    researcher = Agent(role="researcher", goal="collect facts")
    task = Task("collect facts", "facts", researcher)
    try:
        Crew([researcher], [task], process="hierarchical")
        assert False, "expected ValueError"
    except ValueError as e:
        assert "manager" in str(e)


def test_unknown_process_rejected():
    researcher = Agent(role="researcher", goal="collect facts")
    task = Task("collect facts", "facts", researcher)
    try:
        Crew([researcher], [task], process="parallel")
        assert False, "expected ValueError"
    except ValueError as e:
        assert "process" in str(e)


def test_agent_execute_notes_tools():
    agent = Agent(role="coder", goal="write code", tools=["python_repl", "web_search"])
    out = agent.execute("fix the bug", context="")
    assert "python_repl" in out and "web_search" in out


def test_task_run_stores_output():
    agent = Agent(role="writer", goal="write")
    task = Task("draft", "a draft", agent)
    out = task.run("some context")
    assert task.output == out
    assert "writer" in out
