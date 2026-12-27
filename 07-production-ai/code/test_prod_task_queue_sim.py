from prod_task_queue_sim import ScriptedTask, TaskQueueSim


def test_task_succeeds_immediately():
    sim = TaskQueueSim([ScriptedTask("a", fail_times=0, max_retries=2)], n_workers=1)
    sim.run_to_completion()
    assert sim.completed == [(1, "a", 1)]
    assert sim.dead_letters == []
    assert sim.tick_no == 1


def test_task_fails_twice_then_succeeds_within_max_retries():
    sim = TaskQueueSim([ScriptedTask("flaky", fail_times=2, max_retries=2)], n_workers=1)
    sim.run_to_completion()
    assert sim.completed == [(1, "flaky", 3)]
    assert sim.dead_letters == []
    # 3 attempts, one worker, one task picked up per tick
    assert sim.tick_no == 3


def test_task_exhausts_retries_and_lands_in_dead_letter():
    sim = TaskQueueSim([ScriptedTask("bad", fail_times=5, max_retries=2)], n_workers=1)
    sim.run_to_completion()
    assert sim.completed == []
    assert sim.dead_letters == [(1, "bad", 3)]


def test_step_reports_retry_then_dead_letter_events():
    sim = TaskQueueSim([ScriptedTask("bad", fail_times=5, max_retries=1)], n_workers=1)
    ev1 = sim.step()
    assert ev1 == [{"worker": 0, "id": 1, "name": "bad", "attempt": 0, "result": "retry"}]
    ev2 = sim.step()
    assert ev2 == [{"worker": 0, "id": 1, "name": "bad", "attempt": 1, "result": "dead_letter"}]
    assert sim.done()


def test_multi_worker_interleaved_processing():
    tasks = [
        ScriptedTask("t1", fail_times=0, max_retries=2),
        ScriptedTask("t2", fail_times=1, max_retries=2),
        ScriptedTask("t3", fail_times=0, max_retries=2),
        ScriptedTask("t4", fail_times=5, max_retries=1),
    ]
    sim = TaskQueueSim(tasks, n_workers=2)
    # tick 1: worker0 takes t1 (success), worker1 takes t2 (fails, attempt 0 < max_retries -> retry)
    ev1 = sim.step()
    assert [e["name"] for e in ev1] == ["t1", "t2"]
    assert ev1[0]["result"] == "success"
    assert ev1[1]["result"] == "retry"
    # tick 2: worker0 takes t3 (success), worker1 takes t4 attempt0 (fails, 0 < max_retries 1 -> retry)
    ev2 = sim.step()
    assert [e["name"] for e in ev2] == ["t3", "t4"]
    assert ev2[0]["result"] == "success"
    assert ev2[1]["result"] == "retry"
    # tick 3: worker0 takes t2's retried attempt (now succeeds), worker1 takes t4 attempt1 (dead-letter)
    ev3 = sim.step()
    assert [e["name"] for e in ev3] == ["t2", "t4"]
    assert ev3[0]["result"] == "success"
    assert ev3[1]["result"] == "dead_letter"
    assert sim.done()
    assert sorted(sim.completed) == sorted([(1, "t1", 1), (3, "t3", 1), (2, "t2", 2)])
    assert sim.dead_letters == [(4, "t4", 2)]
    assert sim.tick_no == 3


def test_idle_worker_when_queue_drains_before_others():
    sim = TaskQueueSim([ScriptedTask("solo", fail_times=0, max_retries=2)], n_workers=2)
    ev = sim.step()
    assert len(ev) == 1
    assert sim.workers[1] is None
    assert sim.done()
