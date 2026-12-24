"""A minimal stand-in for AutoGen's multi-agent conversation model, stdlib only.

This is NOT the real `autogen`/`autogen-agentchat` package (no network, no LLM, no pip install).
It mirrors the real library's documented shape -- a `ConversableAgent`-like object that receives
a message and replies, several agents placed in a `GroupChat`/`Team` with a turn-taking rule, and
a termination condition that stops the chat -- closely enough that the control-flow lessons
transfer. Every agent "replies" with a scripted stand-in function instead of calling an LLM.

Run:  python autogen_demo.py
"""


class ConversableAgent:
    """Mirrors autogen's ConversableAgent: a name, and a reply function given the shared history."""

    def __init__(self, name, reply_fn):
        self.name = name
        self.reply_fn = reply_fn

    def generate_reply(self, history):
        return self.reply_fn(history)


def is_termination_msg(msg, keyword="APPROVED"):
    """Mirrors the `is_termination_msg` callback AutoGen agents accept."""
    return keyword in msg


class RoundRobinGroupChat:
    """Mirrors AutoGen's GroupChat/RoundRobinGroupChat: agents take fixed turns over a shared history."""

    def __init__(self, agents, termination=is_termination_msg, max_turns=10):
        if len(agents) < 2:
            raise ValueError("a group chat needs at least two agents")
        self.agents = agents
        self.termination = termination
        self.max_turns = max_turns

    def run(self, task):
        history = [{"sender": "user", "text": task}]
        for turn in range(self.max_turns):
            agent = self.agents[turn % len(self.agents)]
            text = agent.generate_reply([m["text"] for m in history])
            history.append({"sender": agent.name, "text": text})
            if self.termination(text):
                return {"history": history, "turns_used": turn + 1, "stopped_early": True}
        return {"history": history, "turns_used": self.max_turns, "stopped_early": False}


class HumanProxyAgent(ConversableAgent):
    """Mirrors AutoGen's UserProxyAgent / human-in-the-loop agent: replies come from a fixed script
    of canned human answers instead of calling input(), so the demo stays deterministic and offline."""

    def __init__(self, name, scripted_answers):
        self.answers = list(scripted_answers)
        self._i = 0
        super().__init__(name, self._next_answer)

    def _next_answer(self, history):
        if self._i >= len(self.answers):
            return "APPROVED"  # run out of script: stop the demo rather than loop forever
        answer = self.answers[self._i]
        self._i += 1
        return answer


def build_coder_reviewer_chat(max_turns=10):
    def coder_reply(history):
        return "code v2" if any("fix" in m for m in history) else "code v1"

    def reviewer_reply(history):
        return "APPROVED" if history[-1] == "code v2" else "please fix the bug"

    coder = ConversableAgent("coder", coder_reply)
    reviewer = ConversableAgent("reviewer", reviewer_reply)
    return RoundRobinGroupChat([coder, reviewer], max_turns=max_turns)


def build_runaway_chat(max_turns=10):
    """Two agents that never say the termination keyword: demonstrates why max_turns matters."""
    def always_checking(history):
        return "let me check again"

    a = ConversableAgent("checker-a", always_checking)
    b = ConversableAgent("checker-b", always_checking)
    return RoundRobinGroupChat([a, b], max_turns=max_turns)


def build_human_in_the_loop_chat(max_turns=10):
    """A coder agent that needs a human's go-ahead before the reviewer will approve."""
    def coder_reply(history):
        return "code v2" if any("looks good" in m for m in history) else "code v1"

    coder = ConversableAgent("coder", coder_reply)
    human = HumanProxyAgent("human", scripted_answers=["looks good"])

    def reviewer_reply(history):
        return "APPROVED" if history[-1] == "code v2" else "waiting on human review"

    reviewer = ConversableAgent("reviewer", reviewer_reply)
    return RoundRobinGroupChat([coder, human, reviewer], max_turns=max_turns)


if __name__ == "__main__":
    print("=== coder/reviewer chat (terminates on APPROVED) ===")
    result = build_coder_reviewer_chat().run("write a function")
    for msg in result["history"]:
        print(f"{msg['sender']:>10}: {msg['text']}")
    print(f"turns used: {result['turns_used']}, stopped early: {result['stopped_early']}")

    print("\n=== runaway chat (no termination keyword, hits max_turns) ===")
    result = build_runaway_chat(max_turns=4).run("keep checking until you are sure")
    for msg in result["history"]:
        print(f"{msg['sender']:>10}: {msg['text']}")
    print(f"turns used: {result['turns_used']}, stopped early: {result['stopped_early']}")

    print("\n=== human-in-the-loop chat ===")
    result = build_human_in_the_loop_chat().run("write a function, get human sign-off")
    for msg in result["history"]:
        print(f"{msg['sender']:>10}: {msg['text']}")
    print(f"turns used: {result['turns_used']}, stopped early: {result['stopped_early']}")
