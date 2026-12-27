# Framework vs raw code

> **Level:** Intermediate · **Reading time:** 9 min · **Phase:** 5 — Frameworks

**In one line:** The same small task — fetch some text, then summarize it — looks almost identical written in plain Python and written with a framework's idioms; the real difference only shows up once the task grows.

**Before you start:** You should have read [LangChain](01-langchain.md) and [LangGraph](02-langgraph.md), and run this phase's own demos ([`fw_mini_chain.py`](../code/fw_mini_chain.py), [`fw_mini_graph.py`](../code/fw_mini_graph.py)).

## Explain it like I'm new

Imagine you need to boil an egg. You could time it with your phone and lift it out by hand — that works fine for one egg. Or you could buy an egg timer with a bell, a rack, and a temperature probe. The timer is genuinely useful once you're cooking six eggs to six different doneness levels at once and can't watch all of them — but for one egg, it's a gadget sitting between you and the pot.

A framework is the egg timer. Raw code is timing it yourself. Neither is "wrong" — the question is always *how many eggs, and how much do you need the gadget's extra features.*

**Words to know:**

- **Raw code** — plain functions or classes you write and own completely, with no third-party orchestration layer.
- **Framework idiom** — the specific pattern a framework wants you to write in (LangChain's `a | b | c`, LangGraph's nodes-and-edges, and so on).
- **Composability** — being able to swap, reorder, or insert a step without rewriting the steps around it.
- **Observability** — being able to see what happened inside a run (which step ran, with what input, how long it took) without adding your own print statements.
- **Abstraction cost** — the price of not seeing the literal code that runs: an extra layer to step through when debugging, and a library API to learn and keep up to date.
- **Teaching stand-in** — this repo's `fw_mini_chain.py` and `fw_mini_graph.py` are small, stdlib-only, offline reproductions of LangChain's pipe syntax and LangGraph's graph runner. They are built to show the *idea*, not to replace the real libraries, which add retries, streaming, tracing, provider integrations and a maintained ecosystem on top of the same core idea.

<!-- anim:09-framework-vs-raw-code -->
## Watch it
![Framework vs raw code: Same two steps, built two ways.](../../assets/anim/09-framework-vs-raw-code.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#09-framework-vs-raw-code).*

## How it works

1. Pick one small task: fetch some text, then summarize it. Two steps, run in order.
2. Write it raw: two plain functions, called one after another, with a variable passed between them.
3. Write it with a framework idiom: wrap each step so it exposes a common interface (here, `invoke`), then join them with `|` so the output of one becomes the input of the next.
4. Both versions do exactly the same work for this task. The framework version becomes worth its cost once you need to swap a step, add retries around just one step, see a trace of what ran, or route between more than one path.

```mermaid
flowchart LR
    T[same task: fetch then summarize] --> R[raw: two function calls] 
    T --> F["framework: fetch | summarize"]
    R --> D{need 3+ of: branching,\nretries, tracing,\nswappable steps,\nmulti-agent?}
    F --> D
    D -->|no| N[stay raw]
    D -->|yes| K[keep/adopt the framework]
```

**Mapping to earlier phases:** this is the same "no framework" row from [Phase 5's comparison table](../README.md#framework-comparison) and the same decision flowchart, made concrete with one task instead of a table of options. The two code blocks below are deliberately trivial — the point of this lesson isn't that one version is longer, it's that at this size they cost about the same, so the deciding factor has to be something other than "which is shorter to write."

**A concrete failure mode:** reaching for a framework before you have the problem it solves. A two-step pipeline wrapped in a framework's `Step`/`Runnable` objects, a retry decorator, a tracer, and a config file is not safer than the raw version — it's the same two function calls with four more places for something to go wrong, and a new API to learn before you can even read the chain. The inverse failure is just as real: still hand-rolling your fifth bespoke retry-with-backoff loop around a multi-step agent that branches three ways, when a framework would have given you that for free and let you focus on the actual logic.

### Worked example

Both versions below do the exact task this repo's `fw_mini_chain.py` demo already runs: fill a prompt template, call a (fake, offline) model, and parse its reply. I ran both and pasted the real output.

**Raw version** — no framework, just two functions:

```python
def build_prompt(letter):
    return f"Name a fruit starting with {letter} please apple"

def fake_model(prompt):
    return "ANSWER: " + prompt.split()[-1].upper()

def parse(reply):
    return reply.removeprefix("ANSWER: ").strip()

def run_raw(letter):
    prompt = build_prompt(letter)
    reply = fake_model(prompt)
    return parse(reply)

print(run_raw("a"))   # APPLE
```

**Framework-idiom version** — this repo's own `fw_mini_chain.py`, doing the identical work via the pipe operator LangChain's LCEL popularized:

```python
from fw_mini_chain import prompt_template, fake_model, parser, Step

chain = prompt_template("Name a fruit starting with {letter} please apple") | Step(fake_model, "model") | Step(parser, "parser")
print(chain.invoke({"letter": "a"}))   # APPLE
```

| | Raw | Framework idiom |
|---|-----|------------------|
| Lines of actual logic | 3 functions, 1 caller | 3 functions wrapped in `Step`, joined with `\|` |
| Output for `letter="a"` | `APPLE` | `APPLE` |
| How you'd add a 4th step | Add a line to `run_raw` | Add `\| Step(new_fn)` to the chain |
| How you'd see each step's input/output | Add your own `print()` calls | Still nothing extra here — a *real* framework adds a tracer; this teaching stand-in doesn't |
| How you'd swap the model | Edit `fake_model`'s body or the call site | Replace `Step(fake_model, "model")` with another `Step`, same chain shape |

Both produce `APPLE`. Nothing about correctness favors either one at this size — the row that matters is "how you'd add a 4th step" and "how you'd swap the model," because that's the kind of change a framework is built to make cheap, at the cost of the extra `Step`/`invoke` vocabulary you had to learn to read the second column.

## Code example

A minimal retry example makes the trade-off sharper, because retries are one of the concrete things a real framework typically gives you almost for free.

Raw: you write the retry loop yourself, every time you need one:

```python
import random

def flaky_call():
    if random.random() < 0.6:
        raise RuntimeError("simulated transient failure")
    return "ok"

def run_with_retries(fn, attempts=3):
    last_err = None
    for i in range(attempts):
        try:
            return fn()
        except RuntimeError as e:
            last_err = e
    raise last_err

print(run_with_retries(flaky_call))
```

Framework idiom: a real framework (or a small decorator you write once and reuse) turns this into a declaration instead of a loop you re-type at every call site:

```python
def with_retries(attempts=3):
    def decorator(fn):
        def wrapped(*args, **kwargs):
            last_err = None
            for _ in range(attempts):
                try:
                    return fn(*args, **kwargs)
                except RuntimeError as e:
                    last_err = e
            raise last_err
        return wrapped
    return decorator

@with_retries(attempts=3)
def flaky_call():
    if random.random() < 0.6:
        raise RuntimeError("simulated transient failure")
    return "ok"

print(flaky_call())
```

The raw retry loop and the decorator run the identical logic — this is the honest version of "a framework buys you retries": in a real framework like LangChain or LangGraph, that decorator (plus backoff, jitter, and a hook into tracing) ships for you, tested, across every step type, instead of being something you write and maintain yourself. The decorator above is exactly what you'd write by hand the first time; a real framework is worth it when you'd otherwise write it, debug it, and copy it to a dozen call sites.

**In real projects:** LangChain's `RunnableRetry` (`chain.with_retry(stop_after_attempt=3)`) and LangGraph's node-level retry policies do this for a whole pipeline, with built-in backoff and the run's trace showing which attempt succeeded — check the current docs, since exact method names change between versions.

## When to use it / when not to

- Stay with raw code for one or two LLM calls, a small script, or anything you need to read top-to-bottom in one sitting to debug.
- Stay with raw code when correctness matters more than convenience and you want zero layers between you and the actual API call.
- Reach for a framework once your task needs **three or more** of: branching logic between different paths, automatic retries around individual steps, built-in tracing/observability across a multi-step run, easily swappable providers (model, vector store, retriever), or coordinating more than one agent. One or two of these you can still hand-roll cheaply; three or more is usually where the hand-rolled version turns into its own small, undocumented framework anyway.
- Skip a framework if its abstraction hides something you specifically need to see right now (the exact prompt text, a retry count, a raw token stream) and you don't yet have a tracing setup to look inside it.
- Remember this repo's own demos (`fw_mini_chain.py`, `fw_mini_graph.py`) are *teaching stand-ins* for the idea, not the real libraries — they intentionally skip retries, streaming, and tracing so the core pattern (pipe syntax, graph of nodes) stays readable in a few dozen lines.

## Common mistakes

- Adopting a framework for its vocabulary, not its features — if you're not using retries, tracing, swappability, or branching, you're paying the abstraction cost for nothing.
- Writing the raw version for a task that badly needs branching or multi-agent coordination, then slowly reinventing a worse, untested version of what a framework already gives you.
- Assuming the framework version is automatically more "production ready." The decision rule is about what the task needs, not which approach looks more serious.
- Mistaking this repo's offline stand-ins for the real libraries' behavior — a real framework's retry/tracing/streaming machinery is substantially more than the `Step`/`MiniGraph` classes here.
- Comparing frameworks only on how short the code looks for a trivial example (exactly what this lesson's two-code-block comparison deliberately avoids leaning on).

## Recap

If you remember only three things:

- At the size of "fetch then summarize," raw code and a framework's idioms cost about the same to write — the framework earns its keep later, not at this size.
- The decision rule: once a task needs 3+ of branching, retries, tracing, swappable providers, or multi-agent coordination, reach for a framework; below that, raw code stays easier to read and debug.
- This repo's `fw_mini_chain.py`/`fw_mini_graph.py` teach the *pattern* (pipe syntax, graph of nodes) offline; a real framework adds retries, streaming, tracing and a maintained integration ecosystem on top of that same pattern.

## Interview questions

1. **Give one concrete reason to skip a framework for a two-step pipeline.**
   <details><summary>Answer</summary>At two steps there's usually no branching, no need for cross-step retries or tracing, and no provider to swap — the framework's abstraction only adds a layer to debug through with nothing yet to show for it.</details>
2. **What's the decision rule for when a framework earns its added dependency?**
   <details><summary>Answer</summary>When the task needs three or more of: branching between paths, automatic retries, built-in tracing/observability, easily swappable providers, or multi-agent coordination. One or two of these are still cheap to hand-roll.</details>
3. **Why is `fw_mini_chain.py` described as a "teaching stand-in" rather than a real framework?**
   <details><summary>Answer</summary>It reproduces LangChain's pipe-operator idea in a few lines of stdlib Python to show the pattern, but it has no retries, streaming, tracing, or provider integrations — the things a real framework adds on top of the same core idea.</details>

## Go deeper

- [Phase 5 overview and framework comparison table](../README.md)
- https://python.langchain.com/docs/concepts/lcel/

**Prev:** [Haystack](08-haystack.md) · **Next:** [Phase 6 — MCP](../../06-mcp/README.md) · **Back to phase:** [Phase 5](../README.md)
