import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from k8s_rolling_update_demo import Deployment, Pod


def test_initial_pods_are_ready_immediately():
    dep = Deployment(desired=3, max_surge=1, max_unavailable=0)
    assert all(p.ready for p in dep.pods)
    assert len(dep.pods) == 3


def test_max_surge_one_never_exceeds_desired_plus_one_live_pods():
    dep = Deployment(desired=3, max_surge=1, max_unavailable=0, ready_after=2)
    dep.roll_to("v2")
    for _, state in dep.history:
        assert len(state) <= 4  # desired(3) + maxSurge(1)


def test_max_surge_one_update_finishes_fully_on_new_version():
    dep = Deployment(desired=3, max_surge=1, max_unavailable=0, ready_after=2)
    history = dep.roll_to("v2")
    assert history[-1][0] == "done"
    assert all(p.version == "v2" for p in dep.pods)
    assert all(p.ready for p in dep.pods)
    assert len(dep.pods) == 3


def test_zero_surge_removes_an_old_pod_before_any_new_pod_exists():
    dep = Deployment(desired=3, max_surge=0, max_unavailable=1, ready_after=2)
    history = dep.roll_to("v2")
    first_action_label, first_state = history[1]
    assert "terminate" in first_action_label
    assert len(first_state) == 2  # dropped to desired - maxUnavailable before any new pod


def test_zero_surge_never_drops_below_min_available():
    dep = Deployment(desired=3, max_surge=0, max_unavailable=1, ready_after=2)
    dep.roll_to("v2")
    for _, state in dep.history:
        live = [s for s in state if "terminating" not in s]
        assert len(live) >= 2  # desired(3) - maxUnavailable(1)


def test_zero_surge_update_eventually_completes():
    dep = Deployment(desired=3, max_surge=0, max_unavailable=1, ready_after=2)
    history = dep.roll_to("v2")
    assert history[-1][0] == "done"
    assert all(p.version == "v2" for p in dep.pods)


def test_pod_not_ready_until_ready_after_ticks_pass():
    pod = Pod("p", "v2", ready_after=3)
    assert not pod.ready
    pod.tick()
    pod.tick()
    assert not pod.ready
    pod.tick()
    assert pod.ready


def test_terminating_pod_is_never_ready_and_does_not_tick():
    pod = Pod("p", "v1", ready_after=0)
    pod.terminating = True
    pod.tick()
    assert pod.ticks_alive == 0
    assert not pod.ready


def test_no_old_pods_means_roll_to_is_a_no_op():
    dep = Deployment(desired=2, max_surge=1, max_unavailable=0, ready_after=0)
    for p in dep.pods:
        p.version = "v2"
    history = dep.roll_to("v2")
    assert history == [("start", history[0][1]), ("done", history[0][1])]
