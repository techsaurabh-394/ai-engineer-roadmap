"""Deterministic, single-threaded simulation of the retry/dead-letter DECISION LOGIC in
prod_task_queue.py's real `TaskQueue` (which uses real threads + queue.Queue + time.sleep).

This module does NOT use threading, queue.Queue, or time.sleep: it is a step-by-step state
machine so it is fully deterministic and testable. It mirrors the real class's exact rule for
what happens to a failing attempt: ``if attempt < max_retries: retry (requeue); else: dead-letter``.

Teaches the same ideas (worker pool, retries with backoff-shaped attempt counting, a dead-letter
list for tasks that exhaust their retries) without needing a live scheduler.
"""
import collections


class ScriptedTask:
    """One task in a scripted scenario: it fails its first `fail_times` attempts, then succeeds
    (unless `fail_times` is large enough that `max_retries` is exhausted first, in which case it
    lands in the dead-letter list -- exactly the same branch the real TaskQueue._worker takes)."""

    __slots__ = ("name", "fail_times", "max_retries")

    def __init__(self, name, fail_times=0, max_retries=2):
        self.name = name
        self.fail_times = fail_times
        self.max_retries = max_retries


class TaskQueueSim:
    def __init__(self, tasks, n_workers=2):
        self.n_workers = n_workers
        self.pending = collections.deque()
        self._next_id = 0
        for t in tasks:
            self._next_id += 1
            self.pending.append({
                "id": self._next_id, "name": t.name, "fail_times": t.fail_times,
                "max_retries": t.max_retries, "attempt": 0,
            })
        self.workers = [None] * n_workers   # last thing each worker did this tick, for display
        self.completed = []                 # (task_id, name, attempts_used)
        self.dead_letters = []              # (task_id, name, attempts_used)
        self.history = []                   # one events list per tick
        self.tick_no = 0

    def done(self):
        return not self.pending

    def step(self):
        """One tick: every worker that has a pending task to pick up does so, FIFO, round-robin
        across workers, and resolves that one attempt immediately (success, retry, or dead-letter).
        Workers with nothing left to pick up go idle for the tick."""
        self.tick_no += 1
        events = []
        for widx in range(self.n_workers):
            if not self.pending:
                self.workers[widx] = None
                continue
            task = self.pending.popleft()
            attempt = task["attempt"]
            will_fail = attempt < task["fail_times"]
            if will_fail:
                if attempt < task["max_retries"]:
                    task["attempt"] = attempt + 1
                    self.pending.append(task)
                    result = "retry"
                else:
                    self.dead_letters.append((task["id"], task["name"], attempt + 1))
                    result = "dead_letter"
            else:
                self.completed.append((task["id"], task["name"], attempt + 1))
                result = "success"
            info = {"worker": widx, "id": task["id"], "name": task["name"], "attempt": attempt, "result": result}
            self.workers[widx] = info
            events.append(info)
        self.history.append(events)
        return events

    def run_to_completion(self, max_ticks=1000):
        while not self.done() and self.tick_no < max_ticks:
            self.step()
        return self


if __name__ == "__main__":
    sim = TaskQueueSim([
        ScriptedTask("embed:hello", fail_times=0, max_retries=2),
        ScriptedTask("embed:bad", fail_times=5, max_retries=2),
        ScriptedTask("embed:flaky", fail_times=2, max_retries=2),
        ScriptedTask("embed:world", fail_times=0, max_retries=2),
    ], n_workers=2)
    sim.run_to_completion()
    print("completed:", sim.completed)
    print("dead_letters:", sim.dead_letters)
    print("ticks used:", sim.tick_no)
