import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from mlflow_tracker_demo import (
    Experiment,
    Run,
    run_three_tuning_runs,
    run_with_an_orphaned_run,
)


def test_run_starts_in_running_state():
    exp = Experiment("e")
    run = exp.start_run()
    assert run.status == "RUNNING"


def test_log_param_and_metric_and_artifact():
    exp = Experiment("e")
    run = exp.start_run()
    run.log_param("chunk_size", 500)
    run.log_metric("hit_rate", 0.82)
    run.log_artifact("report.json")
    assert run.params == {"chunk_size": 500}
    assert run.metrics == {"hit_rate": 0.82}
    assert run.artifacts == ["report.json"]


def test_end_run_sets_finished_status():
    exp = Experiment("e")
    run = exp.start_run()
    run.end_run()
    assert run.status == "FINISHED"


def test_cannot_log_after_run_ended():
    exp = Experiment("e")
    run = exp.start_run()
    run.end_run()
    try:
        run.log_metric("x", 1)
        assert False, "expected RuntimeError"
    except RuntimeError:
        pass


def test_search_runs_filters_by_status():
    exp = Experiment("e")
    r1 = exp.start_run()
    r1.end_run()
    r2 = exp.start_run()  # left running
    assert exp.search_runs(status="FINISHED") == [r1]
    assert exp.search_runs(status="RUNNING") == [r2]
    assert exp.search_runs() == [r1, r2]


def test_best_run_picks_highest_metric_among_finished():
    exp, best = run_three_tuning_runs()
    assert best.params == {"chunk_size": 500}
    assert best.metrics["hit_rate"] == 0.82
    assert all(r.status == "FINISHED" for r in exp.runs)


def test_best_run_returns_none_when_no_matching_runs():
    exp = Experiment("e")
    assert exp.best_run("hit_rate") is None


def test_best_run_ignores_runs_missing_the_metric():
    exp = Experiment("e")
    r1 = exp.start_run()
    r1.log_metric("hit_rate", 0.5)
    r1.end_run()
    r2 = exp.start_run()
    r2.log_param("chunk_size", 999)  # no metric logged
    r2.end_run()
    best = exp.best_run("hit_rate")
    assert best is r1


def test_orphaned_run_is_excluded_from_best_run_by_default():
    exp, naive_best, safe_best = run_with_an_orphaned_run()
    orphan = [r for r in exp.runs if r.status == "RUNNING"][0]
    assert orphan.metrics["hit_rate"] == 0.99
    # naive max() over ALL runs wrongly picks the orphaned, never-finished run
    assert naive_best is orphan
    # best_run() filters to FINISHED and correctly skips it
    assert safe_best.status == "FINISHED"
    assert safe_best.metrics["hit_rate"] == 0.82


def test_run_ids_are_unique_and_increasing():
    exp = Experiment("e")
    r1 = exp.start_run()
    r2 = exp.start_run()
    assert r2.run_id > r1.run_id
