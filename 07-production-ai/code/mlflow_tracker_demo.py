"""A minimal simulation of MLflow's real experiment-tracking API, stdlib only.

This is NOT the real MLflow package (no `mlflow` import, no tracking server, no `mlruns`
folder on disk). It models the one real, documented mechanic that makes experiment tracking
useful: a `Run` records params (inputs you chose) and metrics (numbers you measured) under an
`Experiment`, and you can later search across every run in that experiment to pick a winner.
The method names (`log_param`, `log_metric`, `log_artifact`, `start_run`, `end_run`,
`search_runs`) mirror MLflow's real tracking API shape so the concepts transfer directly.

It also reproduces a real MLflow failure mode: a run that is never explicitly ended stays in
the "RUNNING" state forever (an "orphaned" run), which pollutes comparisons if you don't
filter for it.

Run:  python mlflow_tracker_demo.py
"""

import itertools

_run_id_counter = itertools.count(1)


class Run:
    """Stand-in for an MLflow Run: one try, with params, metrics and artifact names logged."""

    def __init__(self, experiment_name):
        self.run_id = next(_run_id_counter)
        self.experiment_name = experiment_name
        self.params = {}
        self.metrics = {}
        self.artifacts = []
        self.status = "RUNNING"

    def log_param(self, key, value):
        if self.status != "RUNNING":
            raise RuntimeError(f"cannot log_param on a {self.status} run")
        self.params[key] = value

    def log_metric(self, key, value):
        if self.status != "RUNNING":
            raise RuntimeError(f"cannot log_metric on a {self.status} run")
        self.metrics[key] = value

    def log_artifact(self, filename):
        if self.status != "RUNNING":
            raise RuntimeError(f"cannot log_artifact on a {self.status} run")
        self.artifacts.append(filename)

    def end_run(self, status="FINISHED"):
        self.status = status


class Experiment:
    """Stand-in for an MLflow Experiment: a named group of runs, with search."""

    def __init__(self, name):
        self.name = name
        self.runs = []

    def start_run(self):
        run = Run(self.name)
        self.runs.append(run)
        return run

    def search_runs(self, status=None):
        """Return runs, optionally filtered by status. Mirrors mlflow.search_runs filtering."""
        if status is None:
            return list(self.runs)
        return [r for r in self.runs if r.status == status]

    def best_run(self, metric_key, status="FINISHED"):
        """Return the run with the highest value of `metric_key` among runs with `status`.

        Only considers finished runs by default: an orphaned RUNNING run might have an
        incomplete or stale metric value and should not win a comparison.
        """
        candidates = [r for r in self.search_runs(status=status) if metric_key in r.metrics]
        if not candidates:
            return None
        return max(candidates, key=lambda r: r.metrics[metric_key])


def fake_eval(chunk_size):
    """Made-up demo scores standing in for a real retrieval evaluation."""
    return {300: 0.71, 500: 0.82, 800: 0.76}[chunk_size]


def run_three_tuning_runs():
    """Log 3 runs with different hyperparams/metrics, all ended properly, then pick the best."""
    exp = Experiment("rag-tuning")
    for size in (300, 500, 800):
        run = exp.start_run()
        run.log_param("chunk_size", size)
        run.log_metric("hit_rate", fake_eval(size))
        run.log_artifact(f"eval_report_{size}.json")
        run.end_run()
    best = exp.best_run("hit_rate")
    return exp, best


def run_with_an_orphaned_run():
    """Reproduce the 'forgot to end_run' failure mode: one run is never ended.

    The orphaned run is given a metric that LOOKS better than the finished runs, to show why
    naively taking max() over ALL runs (instead of filtering by status) would silently pick a
    run that may not represent a complete, trustworthy evaluation.
    """
    exp = Experiment("rag-tuning-v2")
    for size in (300, 500):
        run = exp.start_run()
        run.log_param("chunk_size", size)
        run.log_metric("hit_rate", fake_eval(size))
        run.end_run()

    # Someone forgot to call end_run() here (e.g. the process crashed, or an exception was
    # raised between logging and the end_run() call lower in the script).
    orphan = exp.start_run()
    orphan.log_param("chunk_size", 999)
    orphan.log_metric("hit_rate", 0.99)  # looks great, but the run never finished

    naive_best = max(exp.search_runs(), key=lambda r: r.metrics.get("hit_rate", -1))
    safe_best = exp.best_run("hit_rate")  # filters to status=FINISHED by default
    return exp, naive_best, safe_best


if __name__ == "__main__":
    exp, best = run_three_tuning_runs()
    print("=== three tuning runs (all properly ended) ===")
    for r in exp.runs:
        print(f"run {r.run_id}: status={r.status} params={r.params} metrics={r.metrics}")
    print(f"best run: {best.run_id} params={best.params} metrics={best.metrics}")

    print()
    print("=== one run never ended (orphaned RUNNING state) ===")
    exp2, naive_best, safe_best = run_with_an_orphaned_run()
    for r in exp2.runs:
        print(f"run {r.run_id}: status={r.status} params={r.params} metrics={r.metrics}")
    print(f"naive max() over ALL runs picks: run {naive_best.run_id} "
          f"(status={naive_best.status}, hit_rate={naive_best.metrics['hit_rate']})")
    print(f"best_run(status=FINISHED) picks: run {safe_best.run_id} "
          f"(status={safe_best.status}, hit_rate={safe_best.metrics['hit_rate']})")
