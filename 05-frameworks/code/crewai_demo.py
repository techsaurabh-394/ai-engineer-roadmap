"""A minimal stand-in for CrewAI's Agent/Task/Crew object model, stdlib only.

This is NOT the real `crewai` package (no network, no LLM, no pip install). It mirrors the real
library's documented shape -- Agent(role, goal, backstory), Task(description, expected_output,
agent), Crew(agents, tasks, process) -- closely enough that the control-flow lessons transfer, but
every agent "thinks" with a scripted stand-in function instead of calling an LLM. Swap `think` for
a real model call and the rest of the shape (sequential handoff, hierarchical delegation) carries
over to the real library.

Run:  python crewai_demo.py
"""


class Agent:
    """Mirrors crewai.Agent's real constructor shape: role, goal, backstory, optional tools."""

    def __init__(self, role, goal, backstory="", tools=None, think=None):
        self.role = role
        self.goal = goal
        self.backstory = backstory
        self.tools = tools or []
        # `think` stands in for the LLM call a real Agent would make. Default: a deterministic
        # stand-in so the demo runs offline with no API key.
        self.think = think or self._default_think

    def _default_think(self, task_description, context):
        tool_note = f" (tools: {', '.join(self.tools)})" if self.tools else ""
        ctx_note = f" using: {context}" if context else " using: nothing (first task)"
        return f"[{self.role}] did '{task_description}'{tool_note}{ctx_note}"

    def execute(self, task_description, context=""):
        return self.think(task_description, context)


class Task:
    """Mirrors crewai.Task: a description, an expected output, and an assigned agent."""

    def __init__(self, description, expected_output, agent):
        self.description = description
        self.expected_output = expected_output
        self.agent = agent
        self.output = None

    def run(self, context):
        self.output = self.agent.execute(self.description, context)
        return self.output


class Crew:
    """Mirrors crewai.Crew: a list of agents, a list of tasks, and a process (sequential/hierarchical)."""

    def __init__(self, agents, tasks, process="sequential", manager=None):
        if process not in ("sequential", "hierarchical"):
            raise ValueError(f"unknown process: {process!r}")
        if process == "hierarchical" and manager is None:
            raise ValueError("hierarchical process needs a manager agent")
        self.agents = agents
        self.tasks = tasks
        self.process = process
        self.manager = manager

    def kickoff(self):
        if self.process == "sequential":
            return self._run_sequential()
        return self._run_hierarchical()

    def _run_sequential(self):
        """Each task's output becomes the context fed into the next task."""
        trace = []
        context = ""
        for task in self.tasks:
            context = task.run(context)
            trace.append({"role": task.agent.role, "task": task.description, "output": context})
        return {"final_output": context, "trace": trace}

    def _run_hierarchical(self):
        """A manager agent decides the order and reviews each result before moving on."""
        trace = []
        context = ""
        remaining = list(self.tasks)
        while remaining:
            # the manager picks the next task to delegate (here: simple FIFO delegation)
            task = remaining.pop(0)
            decision = self.manager.execute(f"delegate '{task.description}' to {task.agent.role}", context)
            trace.append({"role": self.manager.role, "task": f"delegate: {task.description}", "output": decision})
            context = task.run(context)
            trace.append({"role": task.agent.role, "task": task.description, "output": context})
        review = self.manager.execute("final review", context)
        trace.append({"role": self.manager.role, "task": "final review", "output": review})
        return {"final_output": review, "trace": trace}


def build_sequential_crew():
    researcher = Agent(role="researcher", goal="collect accurate facts", backstory="a careful fact-finder")
    writer = Agent(role="writer", goal="draft a clear article", backstory="a fast first-draft writer")
    editor = Agent(role="editor", goal="polish the final text", backstory="a strict line editor")
    tasks = [
        Task("collect facts", "a short list of facts", researcher),
        Task("draft article", "a readable draft", writer),
        Task("polish draft", "a publish-ready article", editor),
    ]
    return Crew([researcher, writer, editor], tasks, process="sequential")


def build_hierarchical_crew():
    manager = Agent(role="manager", goal="get a good article made on time")
    researcher = Agent(role="researcher", goal="collect accurate facts")
    writer = Agent(role="writer", goal="draft a clear article")
    tasks = [
        Task("collect facts", "a short list of facts", researcher),
        Task("draft article", "a readable draft", writer),
    ]
    return Crew([manager, researcher, writer], tasks, process="hierarchical", manager=manager)


if __name__ == "__main__":
    print("=== sequential crew ===")
    seq = build_sequential_crew().kickoff()
    for step in seq["trace"]:
        print(f"{step['role']:>10}: {step['output']}")
    print("final:", seq["final_output"])

    print("\n=== hierarchical crew ===")
    hier = build_hierarchical_crew().kickoff()
    for step in hier["trace"]:
        print(f"{step['role']:>10}: {step['output']}")
    print("final:", hier["final_output"])
