# Kubernetes
> **Level:** Intermediate · **Reading time:** 11 min · **Phase:** 7 — Production AI

**In one line:** Kubernetes runs many containers across many machines and keeps them healthy, scaled and reachable.

**Before you start:** [Docker](02-docker.md). You should know what an image and a container are.

## Explain it like I'm new
Think of a shift manager at a busy store. You say "I want 3 cashiers at all times." If one goes home sick, the manager calls in a replacement. If the line grows, the manager adds more. You describe the goal; the manager does the work.

Kubernetes (often written "K8s", because there are 8 letters between K and s) works the same way. You write a **desired state** in YAML (a plain-text config format). Kubernetes keeps comparing reality to it and fixes differences.

Key words:
- **Pod:** the smallest unit; one or more containers running together.
- **Deployment:** says "run N copies of this pod" and handles rolling updates.
- **Service:** a stable address that load-balances across pods, because pod IPs change.
- **Probes:** health checks. A **liveness** probe restarts a stuck container. A **readiness** probe keeps traffic away until the app is ready (important when a model takes time to load).
- **Resource requests/limits:** how much CPU and memory a pod is guaranteed and how much it may use.

**Words to know:**
-

<!-- anim:03-kubernetes -->
## Watch it
![Kubernetes: Run many containers across many machines and keep them healthy.](../../assets/anim/03-kubernetes.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#03-kubernetes).*

## How it works
1. You build and push an image to a registry.
2. You apply a Deployment and a Service with `kubectl apply -f`.
3. The scheduler places pods on nodes that have enough free resources.
4. The Service sends traffic only to pods that pass readiness.
5. An autoscaler (the Horizontal Pod Autoscaler, HPA) can add pods when CPU is high.

```mermaid
flowchart LR
  U[Users] --> S[Service]
  S --> P1[Pod 1]
  S --> P2[Pod 2]
  S --> P3[Pod 3]
  D[Deployment: replicas 3] -.manages.-> P1
  D -.manages.-> P2
  D -.manages.-> P3
```

**A concrete failure mode:** a bad readiness probe can put a Deployment into a crashloop that looks like a scaling problem but is not. Say a liveness probe is set to hit `/health` starting 5 seconds after the container starts, but the app actually takes 20 seconds to load its model into memory. Kubernetes calls `/health`, gets no response (the app has not finished loading), concludes the container is stuck, and restarts it. The restarted container starts loading the model again, takes another 20 seconds, gets killed again at the 5-second mark — the pod never becomes ready, and `kubectl get pods` shows a climbing `RESTARTS` count with status flipping between `Running` and `CrashLoopBackOff`. The fix is `initialDelaySeconds` long enough for real startup time (or better, a separate `startupProbe` that disables liveness checks until the app reports it has finished loading), and keeping readiness and liveness as two different probes with two different jobs: readiness controls traffic, liveness controls restarts, and a slow-starting app should almost never fail liveness.

### Worked example
You apply a Deployment with `replicas: 3`. Kubernetes starts `pod-a`, `pod-b` and `pod-c`, and the Service sends users to all three.
1. `pod-c` crashes. Actual state is 2 pods, desired is 3.
2. The Deployment notices the gap and starts a replacement pod.
3. The Service skips the new pod until its readiness probe passes, then includes it again.

That is reconciliation for a crash. A **rolling update** (changing the pod's image and reapplying) is the same reconcile loop applied continuously while two versions coexist, governed by two settings: `maxSurge` (how many pods above the desired count are allowed while rolling) and `maxUnavailable` (how many pods below desired are allowed). The runnable sketch below is a stdlib-only simulation of exactly that sequencing — not a real Kubernetes API client, no cluster, no `kubectl` — but it reproduces the real controller's tick-by-tick decisions: add a new pod only while there is surge room, remove an old pod only once the remaining ready pods still satisfy `desired - maxUnavailable`. Full source: [`07-production-ai/code/k8s_rolling_update_demo.py`](../code/k8s_rolling_update_demo.py), tests in [`test_k8s_rolling_update_demo.py`](../code/test_k8s_rolling_update_demo.py).

```python
class Deployment:
    def _tick_decision(self, new_version):
        old_live = self._old_live(new_version)
        surge_room = (self.desired + self.max_surge) - self._live_count()
        if surge_room > 0 and old_live:
            return "scale up a new pod"
        ready_count = sum(1 for p in self.pods if not p.terminating and p.ready)
        min_ready = self.desired - self.max_unavailable
        if old_live and ready_count - min_ready > 0:
            return "terminate an old pod"
        return "wait for new pods to become ready"
```

I ran `python 07-production-ai/code/k8s_rolling_update_demo.py` with `desired=3`. Real, unedited output, two settings compared:

```text
=== rolling update: maxSurge=1, maxUnavailable=0, desired=3 ===
start                                         ['pod-0-v1(ready)', 'pod-1-v1(ready)', 'pod-2-v1(ready)']
tick 1: scale up new pod (surge room 1)       ['pod-0-v1(ready)', 'pod-1-v1(ready)', 'pod-2-v1(ready)', 'pod-3-v2(starting)']
tick 2: waiting for new pods to become ready  ['pod-0-v1(ready)', 'pod-1-v1(ready)', 'pod-2-v1(ready)', 'pod-3-v2(starting)']
tick 3: terminate old pod pod-0-v1            ['pod-1-v1(ready)', 'pod-2-v1(ready)', 'pod-3-v2(ready)']
...
done                                          ['pod-3-v2(ready)', 'pod-4-v2(ready)', 'pod-5-v2(ready)']

=== rolling update: maxSurge=0, maxUnavailable=1, desired=3 (no extra pods allowed) ===
start                                         ['pod-0-v1(ready)', 'pod-1-v1(ready)', 'pod-2-v1(ready)']
tick 1: terminate old pod pod-0-v1            ['pod-1-v1(ready)', 'pod-2-v1(ready)']
tick 2: scale up new pod (surge room 1)       ['pod-1-v1(ready)', 'pod-2-v1(ready)', 'pod-3-v2(starting)']
...
done                                          ['pod-3-v2(ready)', 'pod-4-v2(ready)']
```

Reading the `maxSurge=1, maxUnavailable=0` trace: the cluster briefly runs **4** pods (3 desired + 1 surge) so a new pod can finish starting *before* an old one is removed — users never see fewer than 3 ready pods. Reading the `maxSurge=0, maxUnavailable=1` trace: there is never a 4th pod, so the controller has no choice but to remove an old pod *first* (tick 1, before any new pod even exists) to make room, which means the fleet runs at only 2 ready pods for a few ticks. This is the real, concrete tradeoff `maxSurge`/`maxUnavailable` make visible: surge avoids ever dipping below capacity but briefly costs extra resources; zero surge saves resources but tolerates a dip in available replicas. Note the final `maxSurge=0` run ends with only 2 pods total, not 3 — this toy model stops once no old pods remain rather than topping back up to the full desired count, which is a simplification: a real Deployment's reconcile loop keeps running indefinitely and would add a 3rd `v2` pod on its very next tick.

## Code example
See the full runnable simulation above and in [`07-production-ai/code/k8s_rolling_update_demo.py`](../code/k8s_rolling_update_demo.py) (stdlib only, run with `python k8s_rolling_update_demo.py`). It is a simplified model of a Deployment controller's rolling-update sequencing, not a real Kubernetes client — nothing here talks to an actual API server or cluster.

### In real projects
A minimal Deployment and Service for the API from topic 1:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: rag-api
spec:
  replicas: 2
  selector:
    matchLabels:
      app: rag-api
  template:
    metadata:
      labels:
        app: rag-api
    spec:
      containers:
        - name: api
          image: ghcr.io/your-org/rag-api:1.0.0   # use a pinned tag
          ports:
            - containerPort: 8000
          env:
            - name: LLM_API_KEY
              valueFrom:
                secretKeyRef:
                  name: llm-secrets
                  key: api-key
          readinessProbe:
            httpGet:
              path: /health
              port: 8000
            initialDelaySeconds: 5
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /health
              port: 8000
            initialDelaySeconds: 15
            periodSeconds: 20
          resources:
            requests:
              cpu: "250m"
              memory: "256Mi"
            limits:
              cpu: "1"
              memory: "512Mi"
---
apiVersion: v1
kind: Service
metadata:
  name: rag-api
spec:
  selector:
    app: rag-api
  ports:
    - port: 80
      targetPort: 8000
```

The numbers are starting points, not recommendations; measure your own app. Create the secret with `kubectl create secret generic llm-secrets --from-literal=api-key=...`. See the [Kubernetes docs](https://kubernetes.io/docs/).

## When to use it / when not to
- Use it when you run several services, need rolling updates, autoscaling and self-healing.
- Skip it for a single small app. A managed platform or one VM with Docker Compose is simpler.
- Kubernetes has a real learning curve and operating cost. Managed offerings from cloud providers reduce it.

## Common mistakes
- No resource limits, so one pod starves its neighbours.
- A liveness probe that fails while the model is still loading, causing restart loops. Use readiness, or a startup delay.
- Secrets written in plain YAML in Git.
- Using the `latest` image tag.
- Scaling pods but forgetting the LLM provider's rate limits.

## Recap

**If you remember only three things:**
- You describe the desired state; Kubernetes keeps comparing it to reality and fixes the gap.
- A Deployment keeps N pods running, and a Service gives them one stable address.
- Readiness decides who gets traffic; liveness decides who gets restarted.

## Interview questions
**1. Readiness vs liveness probe?**
<details><summary>Answer</summary>Readiness decides whether the pod receives traffic. Liveness decides whether the container should be restarted.</details>

**2. Why a Service in front of pods?**
<details><summary>Answer</summary>Pods come and go and their IPs change. A Service gives a stable name and load-balances across healthy pods.</details>

**3. Do you always need Kubernetes for an LLM app?**
<details><summary>Answer</summary>No. For small apps a managed container platform or a single VM is cheaper to run. Use Kubernetes when scale and operations justify it.</details>

## Go deeper
- [Kubernetes documentation](https://kubernetes.io/docs/)

**Prev:** [02-docker.md](02-docker.md) · **Next:** [04-redis.md](04-redis.md) · **Back to phase:** [Phase 7](../README.md)
