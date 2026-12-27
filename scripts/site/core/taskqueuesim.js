/* JavaScript port of 07-production-ai/code/prod_task_queue_sim.py: a deterministic,
   single-threaded simulation of a background task queue's worker-pool / retry / dead-letter
   decision logic (same rule as the real threaded TaskQueue in prod_task_queue.py: if attempt <
   max_retries, requeue; otherwise dead-letter). No real timers/threads -- a step() advances one
   tick. scripts/test_site_parity.py runs this under node and compares it with the Python. */
(function (root) {
  'use strict';
  var AIER = root.AIER || (root.AIER = {});

  /** newSim(tasks, nWorkers) -> sim state. tasks: array of {name, failTimes, maxRetries}. */
  function newSim(tasks, nWorkers) {
    var pending = [];
    var nextId = 0;
    tasks.forEach(function (t) {
      nextId += 1;
      pending.push({ id: nextId, name: t.name, failTimes: t.failTimes || 0,
        maxRetries: t.maxRetries === undefined ? 2 : t.maxRetries, attempt: 0 });
    });
    return {
      nWorkers: nWorkers === undefined ? 2 : nWorkers, pending: pending,
      workers: new Array(nWorkers === undefined ? 2 : nWorkers).fill(null),
      completed: [], deadLetters: [], history: [], tickNo: 0
    };
  }

  function done(sim) { return sim.pending.length === 0; }

  /** step(sim): advances one tick in place (mutates sim), returns this tick's events array --
      same mutate-in-place contract as agentbudget.js's charge(), safe because a fresh sim is
      built once per run and never shared across parity_node.js calls. */
  function step(sim) {
    sim.tickNo += 1;
    var events = [];
    for (var widx = 0; widx < sim.nWorkers; widx++) {
      if (sim.pending.length === 0) { sim.workers[widx] = null; continue; }
      var task = sim.pending.shift();
      var attempt = task.attempt;
      var willFail = attempt < task.failTimes;
      var result;
      if (willFail) {
        if (attempt < task.maxRetries) {
          task.attempt = attempt + 1;
          sim.pending.push(task);
          result = 'retry';
        } else {
          sim.deadLetters.push([task.id, task.name, attempt + 1]);
          result = 'dead_letter';
        }
      } else {
        sim.completed.push([task.id, task.name, attempt + 1]);
        result = 'success';
      }
      var info = { worker: widx, id: task.id, name: task.name, attempt: attempt, result: result };
      sim.workers[widx] = info;
      events.push(info);
    }
    sim.history.push(events);
    return events;
  }

  function runToCompletion(sim, maxTicks) {
    maxTicks = maxTicks === undefined ? 1000 : maxTicks;
    while (!done(sim) && sim.tickNo < maxTicks) step(sim);
    return sim;
  }

  /** runScenario(tasks, nWorkers, maxTicks) -> {completed, deadLetters, ticks, history}: a pure
      functional wrapper (build fresh, run to completion, return a plain JSON-friendly result) --
      the shape every parity op in this repo uses for a short-lived stateful object. */
  function runScenario(tasks, nWorkers, maxTicks) {
    var sim = newSim(tasks, nWorkers);
    runToCompletion(sim, maxTicks);
    return { completed: sim.completed, deadLetters: sim.deadLetters, ticks: sim.tickNo, history: sim.history };
  }

  AIER.taskqueuesim = { newSim: newSim, done: done, step: step, runToCompletion: runToCompletion, runScenario: runScenario };
  if (typeof module === 'object' && module.exports) module.exports = AIER.taskqueuesim;
})(typeof self !== 'undefined' ? self : globalThis);
