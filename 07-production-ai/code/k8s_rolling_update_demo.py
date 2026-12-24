"""A minimal simulation of a Kubernetes Deployment rolling update, stdlib only.

This is NOT actually talking to a Kubernetes API server or any cluster (no `kubectl`, no
`kubernetes` client library, nothing network-bound). It models the real, documented sequencing a
Deployment controller follows when you change a pod's image and it needs to roll new pods in
while rolling old pods out, respecting `maxSurge` (how many pods ABOVE the desired count are
allowed while rolling) and `maxUnavailable` (how many pods BELOW the desired count are allowed).
Readiness is simulated with a fixed number of reconcile ticks a new pod needs before it reports
ready -- standing in for a real readiness probe needing a few checks to pass.

Run:  python k8s_rolling_update_demo.py
"""


class Pod:
    def __init__(self, name, version, ready_after=2):
        self.name = name
        self.version = version
        self.ready_after = ready_after
        self.ticks_alive = 0
        self.terminating = False

    def tick(self):
        if not self.terminating:
            self.ticks_alive += 1

    @property
    def ready(self):
        return not self.terminating and self.ticks_alive >= self.ready_after


class Deployment:
    """A simplified rolling-update controller for one Deployment.

    Mirrors the real controller's loop: while old pods remain, bring up new pods up to
    `desired + max_surge`, wait for them to become ready, then terminate old pods down to
    `desired - max_unavailable` at a time, and repeat until every pod is on the new version.
    """

    def __init__(self, desired, max_surge=1, max_unavailable=0, ready_after=2):
        self.desired = desired
        self.max_surge = max_surge
        self.max_unavailable = max_unavailable
        self.ready_after = ready_after
        self.pods = [Pod(f"pod-{i}-v1", "v1", ready_after=0) for i in range(desired)]
        self._next_id = desired
        self.history = []

    def _snapshot(self, label):
        state = [
            f"{p.name}{'(terminating)' if p.terminating else '(ready)' if p.ready else '(starting)'}"
            for p in self.pods
        ]
        self.history.append((label, list(state)))

    def _live_count(self):
        return sum(1 for p in self.pods if not p.terminating)

    def _old_live(self, new_version):
        return [p for p in self.pods if not p.terminating and p.version != new_version]

    def roll_to(self, new_version, max_ticks=20):
        """Runs the rolling update loop until every pod is on `new_version` or max_ticks elapses."""
        self._snapshot("start")
        ticks = 0
        while self._old_live(new_version) and ticks < max_ticks:
            ticks += 1
            for p in self.pods:
                p.tick()

            old_live = self._old_live(new_version)
            surge_room = (self.desired + self.max_surge) - self._live_count()
            if surge_room > 0 and old_live:
                self.pods.append(Pod(f"pod-{self._next_id}-{new_version}", new_version, self.ready_after))
                self._next_id += 1
                self._snapshot(f"tick {ticks}: scale up new pod (surge room {surge_room})")
                continue

            # Removal is gated on READY count, not total pod count: a pod still starting up
            # does not count toward availability yet, so we can only remove an old pod while
            # the remaining ready pods still satisfy desired - maxUnavailable. With maxSurge=0
            # this is what lets the controller remove an old pod BEFORE any new pod exists --
            # exactly how a real zero-surge rolling update has to bootstrap.
            ready_count = sum(1 for p in self.pods if not p.terminating and p.ready)
            min_ready = self.desired - self.max_unavailable
            room_to_remove = ready_count - min_ready
            if old_live and room_to_remove > 0:
                victim = old_live[0]
                victim.terminating = True
                self.pods = [p for p in self.pods if p is not victim]
                self._snapshot(f"tick {ticks}: terminate old pod {victim.name}")
                continue

            self._snapshot(f"tick {ticks}: waiting for new pods to become ready")

        self._snapshot("done" if not self._old_live(new_version) else "max_ticks reached")
        return self.history


if __name__ == "__main__":
    print("=== rolling update: maxSurge=1, maxUnavailable=0, desired=3 ===")
    dep = Deployment(desired=3, max_surge=1, max_unavailable=0, ready_after=2)
    for label, state in dep.roll_to("v2"):
        print(f"{label:45s} {state}")

    print("\n=== rolling update: maxSurge=0, maxUnavailable=1, desired=3 (no extra pods allowed) ===")
    dep2 = Deployment(desired=3, max_surge=0, max_unavailable=1, ready_after=2)
    for label, state in dep2.roll_to("v2"):
        print(f"{label:45s} {state}")
