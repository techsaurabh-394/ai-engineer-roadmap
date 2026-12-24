# AutoGen

> **Level:** Advanced · **Reading time:** 10 min · **Phase:** 5 — Frameworks

**In one line:** AutoGen is Microsoft's framework for multi-agent systems where agents talk to each other by sending messages.

**Before you start:** You should know what an agent is ([What is an AI agent](../../04-agentic-ai/topics/01-what-is-an-ai-agent.md)), the multi-agent idea ([Multi-agent systems](../../04-agentic-ai/topics/13-multi-agent-systems.md)) and the critic pattern ([Reflection](../../04-agentic-ai/topics/06-reflection.md)).

## Explain it like I'm new

Think of a group chat. A coder posts a script, a reviewer replies with problems, the coder fixes them, and the chat ends when the reviewer says "approved". AutoGen builds agent systems around that conversation model.

The key idea is that agents are message-passing actors. Control flow comes from who talks to whom, and when the conversation stops.

**Words to know (check the docs, since the project has had major version changes and several APIs):**

- **Agent** — an entity that receives messages and replies, backed by an LLM, a human or code.
- **Team / group chat** — several agents taking turns under a rule, such as round-robin.
- **Termination condition** — a rule that ends the chat (a keyword, a max number of messages).
- **Tool** — a function an agent can call, including running generated code.
- **Human proxy** — an agent that asks a person for input.
- **Actor** — a small unit that keeps its own state and only talks by sending and receiving messages.
- **Round-robin** — taking turns in a fixed order: A, B, A, B, and so on.
- **History** — the shared list of all messages so far.

<!-- anim:06-autogen -->
## Watch it
![AutoGen: Agents solve problems by messaging each other.](../../assets/anim/06-autogen.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#06-autogen).*

## How it works

1. Create agents. Each is given a name and a way to produce a reply given the shared message history (a real agent calls an LLM here; AutoGen also ships a `UserProxyAgent`/human-proxy that asks a person instead).
2. Place them in a team with a turn-taking rule — `RoundRobinGroupChat` cycles through agents in a fixed order; AutoGen also has selector-based chats where an LLM picks who speaks next.
3. Send a task as the first message. This becomes message 0 in the shared history.
4. Agents reply in turn. Each agent sees the *entire* shared history (not just the last message), so later agents can refer back to anything said earlier.
5. The run stops when a termination condition fires (a keyword appears, a maximum number of turns is reached, or a human says to stop) — whichever comes first.

```mermaid
flowchart LR
    U[task] --> C[Coder] --> R[Reviewer]
    R -->|issues found| C
    R -->|APPROVED| E[stop]
```

**Mapping:** this is the multi-agent pattern from [Phase 4](../../04-agentic-ai/README.md), with the shared message history as memory. The reviewer loop is the "critic" or reflection pattern. Because every agent reads the same growing history, memory here is cheap to implement (just a list) but expensive to run: each new turn re-sends the whole history to whichever LLM is backing that agent, so cost grows roughly with the square of the number of turns, not linearly.

**A concrete failure mode:** forgetting (or mis-writing) the termination condition. If the keyword check is case-sensitive and the model replies "approved" in lowercase instead of "APPROVED", the chat never stops on its own and keeps running until `max_turns` — silently burning tokens on every turn in between. A safer pattern used in real AutoGen projects is to check termination on a *structured* signal (a specific tool call, or a JSON field like `{"status": "approved"}`) rather than a raw string match in free text, precisely because free-text matching is one typo away from an infinite-feeling loop capped only by your turn limit.

### Worked example

The code example below is a runnable, stdlib-only stand-in for AutoGen's conversation model: a `ConversableAgent` class (name plus a reply function given the shared history), a `RoundRobinGroupChat` class (fixed turn order, a termination check, a `max_turns` cap), and a `HumanProxyAgent` that replies from a scripted list instead of calling `input()` so the demo stays deterministic and offline. It is not the real `autogen`/`autogen-agentchat` package — no network, no LLM, no `pip install` — but it mirrors the real classes' documented shape. Full source: [`05-frameworks/code/autogen_demo.py`](../code/autogen_demo.py), tests in [`test_autogen_demo.py`](../code/test_autogen_demo.py).

```python
class ConversableAgent:
    def __init__(self, name, reply_fn):
        self.name, self.reply_fn = name, reply_fn

    def generate_reply(self, history):
        return self.reply_fn(history)


class RoundRobinGroupChat:
    def __init__(self, agents, termination=lambda m: "APPROVED" in m, max_turns=10):
        self.agents, self.termination, self.max_turns = agents, termination, max_turns

    def run(self, task):
        history = [{"sender": "user", "text": task}]
        for turn in range(self.max_turns):
            agent = self.agents[turn % len(self.agents)]
            text = agent.generate_reply([m["text"] for m in history])
            history.append({"sender": agent.name, "text": text})
            if self.termination(text):
                return {"history": history, "turns_used": turn + 1, "stopped_early": True}
        return {"history": history, "turns_used": self.max_turns, "stopped_early": False}
```

(The full file also has a `HumanProxyAgent` and three ready-made scenarios — see the linked source.)

I ran `python 05-frameworks/code/autogen_demo.py`. Real, unedited output:

```text
=== coder/reviewer chat (terminates on APPROVED) ===
      user: write a function
     coder: code v1
  reviewer: please fix the bug
     coder: code v2
  reviewer: APPROVED
turns used: 4, stopped early: True

=== runaway chat (no termination keyword, hits max_turns) ===
      user: keep checking until you are sure
 checker-a: let me check again
 checker-b: let me check again
 checker-a: let me check again
 checker-b: let me check again
turns used: 4, stopped early: False

=== human-in-the-loop chat ===
      user: write a function, get human sign-off
     coder: code v1
     human: looks good
  reviewer: waiting on human review
     coder: code v2
     human: APPROVED
turns used: 5, stopped early: True
```

Three things worth noticing in that real output. First, the coder/reviewer chat stops at 4 turns, not the `max_turns=10` ceiling, because `RoundRobinGroupChat.run` checks the termination condition after every single turn, not just at the end. Second, the runaway chat (no agent ever says a termination keyword) runs to exactly `max_turns=4` and reports `stopped_early: False` — this is the chat equivalent of the "no termination condition" mistake below, made concrete. Third, in the human-in-the-loop run, the `human` agent's second turn prints `APPROVED` not because anyone approved anything, but because `HumanProxyAgent` ran out of its scripted answers and fell back to a safety default — a reminder that a scripted/offline stand-in for a human is not the same as an actual person reviewing output, and the real AutoGen `UserProxyAgent` would genuinely block on `input()` there instead.

## Code example

See the full runnable stand-in above and in [`05-frameworks/code/autogen_demo.py`](../code/autogen_demo.py) (stdlib only, no `autogen` install needed, run with `python autogen_demo.py`). It includes three scenarios: a terminating coder/reviewer loop, a runaway loop with no termination keyword, and a human-in-the-loop chat.

**In real projects:** AutoGen is split into layers and its API differs across versions. Read the current docs before writing code: https://microsoft.github.io/autogen/

## When to use it / when not to

- Use it for research and prototypes of agents that debate, review or write and run code.
- Use it when conversation between agents is the natural model.
- Skip it for fixed, predictable workflows. Plain code or a graph is easier to test.
- Be careful with code execution: run it in a sandbox.

## Common mistakes

- No termination condition, so agents chat forever and burn tokens.
- Running model-written code directly on your machine.
- Letting history grow without limit, which exceeds the context window.
- Using old tutorials from a different major version.
- Confusing a group chat with one agent that talks to itself. Each agent has its own role and instructions, and they only share the history.

## Recap

If you remember only three things:

- In AutoGen, agents work by sending messages to each other, so the conversation is the program.
- It fits research and prototypes where agents debate, review, or write and run code.
- Run any generated code in a sandbox. For fixed, predictable workflows, plain code or a graph is easier to test.

## Interview questions

1. **What is a termination condition?**
   <details><summary>Answer</summary>A rule that stops a multi-agent chat, such as a keyword or a maximum message count. Without one, cost can grow without limit.</details>
2. **How does AutoGen differ from a graph framework?**
   <details><summary>Answer</summary>Control flow emerges from conversation between agents, rather than from edges you define in advance.</details>
3. **Why sandbox code execution?**
   <details><summary>Answer</summary>Model-written code is untrusted. A sandbox (container) limits damage from bugs or malicious output.</details>

## Go deeper

- https://microsoft.github.io/autogen/

**Prev:** [CrewAI](05-crewai.md) · **Next:** [DSPy](07-dspy.md) · **Back to phase:** [Phase 5](../README.md)
