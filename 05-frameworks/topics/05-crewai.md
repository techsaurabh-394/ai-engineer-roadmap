# CrewAI

> **Level:** Intermediate · **Reading time:** 10 min · **Phase:** 5 — Frameworks

**In one line:** CrewAI organizes several LLM agents as a "crew" where each agent has a role and goal and works through assigned tasks.

**Before you start:** You should know what an agent is ([What is an AI agent](../../04-agentic-ai/topics/01-what-is-an-ai-agent.md)) and the idea of several agents working together ([Multi-agent systems](../../04-agentic-ai/topics/13-multi-agent-systems.md)).

## Explain it like I'm new

Think of a small newsroom. A researcher gathers facts, a writer drafts, an editor checks. Each has a job title and a clear task. CrewAI uses this team metaphor: you describe roles and tasks in plain language, and the framework runs them in order.

It suits workflows that already look like a pipeline of roles. The cost is that every agent is an extra LLM call or many, so runs are slower and pricier than one well-written prompt.

**Words to know (check the docs for exact current options):**

- **Agent** — a role, a goal and a backstory, plus optional tools.
- **Task** — a description of work and its expected output, assigned to an agent.
- **Crew** — the group of agents and tasks, and how they run.
- **Process** — the execution style, such as sequential (one after another) or hierarchical (a manager delegates).
- **Tool** — a function an agent may call.
- **Role / goal / backstory** — plain-language text that is placed in the agent's prompt to shape how it behaves.
- **Context** — the earlier output handed to the next agent as input.

<!-- anim:05-crewai -->
## Watch it
![CrewAI: A crew of role-playing agents working through tasks.](../../assets/anim/05-crewai.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#05-crewai).*

## How it works

1. Define agents with roles, goals and (optionally) a backstory and a list of tools.
2. Define tasks: a description, the expected output, and the agent assigned to do it.
3. Group agents and tasks in a crew, and pick a process: `sequential` or `hierarchical`.
4. Start (`kickoff`) the crew.
   - In **sequential** mode, tasks run in the order given, and each task's output becomes the context string handed to the next task's agent.
   - In **hierarchical** mode, a manager agent (not one of the worker agents) decides what to delegate next, hands a task to the right worker, and reviews the result before deciding what happens next. CrewAI's real hierarchical process can also let the manager re-delegate or ask a worker to redo a task; the demo below keeps it simple (FIFO delegation, one manager review at the end) so the control flow is easy to read, but the three-role shape (manager decides, worker executes, manager reviews) is the real pattern.

```mermaid
flowchart LR
    T1[Task: research] --> A1[Researcher agent] --> T2[Task: write] --> A2[Writer agent] --> T3[Task: edit] --> A3[Editor agent] --> F[final output]
```

**Mapping:** this is the multi-agent pattern from [Phase 4](../../04-agentic-ai/README.md): specialist agents passing work along. Each agent is an agent loop with its own prompt. Memory is the context handed from task to task — there is no shared long-term memory by default, only this single string, so anything the researcher learned and the writer did not explicitly restate in its own output is lost to the editor.

**A concrete failure mode:** because context is just one string carried forward, a crew with many sequential tasks is a game of telephone. If the writer's task description does not say "keep all facts from the research step, including sources," the writer may paraphrase and drop a number or a caveat, and the editor — who never sees the original research output, only the writer's version — has no way to catch it. The fix in real CrewAI projects is either to keep tasks few and each one's `expected_output` explicit about what must be preserved, or to give the editor task access to earlier outputs directly (CrewAI supports a task's `context` parameter listing which earlier tasks it can see, not just the immediately preceding one) rather than relying on the default single-string handoff.

### Worked example

The code example below is a runnable, stdlib-only stand-in for CrewAI's real object model: an `Agent` class (role, goal, backstory, tools), a `Task` class (description, expected output, assigned agent) and a `Crew` class that supports both `sequential` and `hierarchical` processes. It is not the real `crewai` package — no network call, no LLM, no `pip install` — but the class names and constructor shapes mirror the real library's documented API closely enough that reading CrewAI's own quickstart afterward feels familiar. Full source: [`05-frameworks/code/crewai_demo.py`](../code/crewai_demo.py), tests in [`test_crewai_demo.py`](../code/test_crewai_demo.py).

```python
class Agent:
    def __init__(self, role, goal, backstory="", tools=None, think=None):
        self.role, self.goal, self.backstory, self.tools = role, goal, backstory, tools or []
        self.think = think or self._default_think

    def _default_think(self, task_description, context):
        tool_note = f" (tools: {', '.join(self.tools)})" if self.tools else ""
        ctx_note = f" using: {context}" if context else " using: nothing (first task)"
        return f"[{self.role}] did '{task_description}'{tool_note}{ctx_note}"

    def execute(self, task_description, context=""):
        return self.think(task_description, context)


class Task:
    def __init__(self, description, expected_output, agent):
        self.description, self.expected_output, self.agent = description, expected_output, agent

    def run(self, context):
        self.output = self.agent.execute(self.description, context)
        return self.output


class Crew:
    def __init__(self, agents, tasks, process="sequential", manager=None):
        self.agents, self.tasks, self.process, self.manager = agents, tasks, process, manager

    def kickoff(self):
        context, trace = "", []
        for task in self.tasks:
            context = task.run(context)
            trace.append({"role": task.agent.role, "output": context})
        return {"final_output": context, "trace": trace}
```

(The full file also has a `hierarchical` branch where a `manager` agent delegates and reviews — see the linked source for the complete, runnable version with both processes and the input validation CrewAI's real `Crew` constructor does, such as requiring a manager for `hierarchical`.)

I ran `python 05-frameworks/code/crewai_demo.py`. Real, unedited output:

```text
=== sequential crew ===
researcher: [researcher] did 'collect facts' using: nothing (first task)
    writer: [writer] did 'draft article' using: [researcher] did 'collect facts' using: nothing (first task)
    editor: [editor] did 'polish draft' using: [writer] did 'draft article' using: [researcher] did 'collect facts' using: nothing (first task)
final: [editor] did 'polish draft' using: [writer] did 'draft article' using: [researcher] did 'collect facts' using: nothing (first task)

=== hierarchical crew ===
   manager: [manager] did 'delegate 'collect facts' to researcher' using: nothing (first task)
researcher: [researcher] did 'collect facts' using: nothing (first task)
   manager: [manager] did 'delegate 'draft article' to writer' using: [researcher] did 'collect facts' using: nothing (first task)
    writer: [writer] did 'draft article' using: [researcher] did 'collect facts' using: nothing (first task)
   manager: [manager] did 'final review' using: [writer] did 'draft article' using: [researcher] did 'collect facts' using: nothing (first task)
final: [manager] did 'final review' using: [writer] did 'draft article' using: [researcher] did 'collect facts' using: nothing (first task)
```

Reading the sequential trace: the `researcher` sees `nothing (first task)` because it runs first with an empty context string. The `writer`'s output *contains* the researcher's full output string as its context — you can literally read the whole prior chain embedded inside each later line, which is what "each task's output becomes context for the next" means concretely. The hierarchical trace has two extra `manager` lines around each worker task (one to delegate, one to review at the end) that the sequential trace does not — that overhead (more LLM calls per unit of work) is the real cost of the hierarchical process, traded for the manager being able to decide and re-route rather than following a fixed order.

## Code example

See the full runnable stand-in above and in [`05-frameworks/code/crewai_demo.py`](../code/crewai_demo.py) (stdlib only, no `crewai` install needed, run with `python crewai_demo.py`). It builds both a `build_sequential_crew()` and a `build_hierarchical_crew()` so you can compare the two processes' traces side by side, as in the worked example.

**In real projects:** CrewAI is defined with `Agent`, `Task` and `Crew` classes, often configured with YAML files. Its API has changed between versions, so follow the current quickstart: https://docs.crewai.com/

## When to use it / when not to

- Use it when your task splits cleanly into roles and you want quick, readable setup.
- Use it for demos and content pipelines.
- Skip it if one agent with tools can do the job. More agents mean more cost and more failure points.
- Skip it when you need exact control over branching and state; use a graph framework.

## Common mistakes

- Creating many agents for what is one prompt.
- Vague task descriptions and no expected output.
- No review step, so errors pass down the chain.
- Not logging each agent's output, making failures hard to find.
- Mixing up an *agent* with a *task*. The agent is who does the work. The task is what needs doing and what a good result looks like.

## Recap

If you remember only three things:

- CrewAI sets up several agents as a crew. Each agent has a role and a goal, and works through the tasks you assign.
- It suits work that splits cleanly into roles, such as research then write then review, and it is quick to read and set up.
- More agents mean more cost and more places to fail. If one agent with tools can do the job, use one.

## Interview questions

1. **What are the three core CrewAI objects?**
   <details><summary>Answer</summary>Agent (role, goal), Task (work and expected output) and Crew (the team and its process).</details>
2. **Sequential vs hierarchical process?**
   <details><summary>Answer</summary>Sequential runs tasks in a fixed order. Hierarchical adds a manager agent that delegates and reviews.</details>
3. **When is multi-agent worse than single-agent?**
   <details><summary>Answer</summary>When the task is simple. Extra agents add latency, cost and places for errors without adding ability.</details>

## Go deeper

- https://docs.crewai.com/

**Prev:** [OpenAI Agents SDK](04-openai-agents-sdk.md) · **Next:** [AutoGen](06-autogen.md) · **Back to phase:** [Phase 5](../README.md)
