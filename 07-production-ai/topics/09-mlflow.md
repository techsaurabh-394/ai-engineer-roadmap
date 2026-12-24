# MLflow
> **Level:** Intermediate · **Reading time:** 8 min · **Phase:** 7 — Production AI

**In one line:** MLflow is an open-source tool that records your experiments (settings, scores, files) so you can compare runs and reproduce the best one.

**Before you start:** [LangSmith](08-langsmith.md) and [Chunking](../../01-rag-foundations/topics/04-chunking.md). You should know that RAG splits documents into chunks, and that a score is a number you measure.

## Explain it like I'm new
Imagine a cooking notebook. Every time you try a recipe you write the ingredients, the oven temperature and how it tasted. Later you can say "the version with less salt at 180°C was best."

Without notes, AI work becomes chaos: "Which chunk size gave that good score last Tuesday?" MLflow is the notebook.

**Words to know:**
- **Run:** one try (one training, or one evaluation of your RAG pipeline).
- **Parameter:** an input setting, like `chunk_size=500`.
- **Metric:** a number result, like `hit_rate=0.82`. It can be logged over time.
- **Artifact:** a file you keep, such as a plot or a prompt file.
- **Experiment:** a group of related runs.
- **Model registry:** a place to version and promote models.
- **Hit rate:** the share of test questions where retrieval found the right chunk. 0.82 means 82 out of 100.
- **Reproduce:** run the same settings again and get the same result. You can only do this if you wrote the settings down.

MLflow started with classic machine learning and also has features for LLM apps (tracing, evaluation). Check the [MLflow docs](https://mlflow.org/docs/latest/) for current GenAI features.

<!-- anim:09-mlflow -->
## Watch it
![MLflow: Record experiments so the best run can be compared and reproduced.](../../assets/anim/09-mlflow.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#09-mlflow).*

## How it works
1. Start a run (inside an experiment, a named group of related runs).
2. Log parameters (what you changed).
3. Log metrics (what you measured).
4. Log artifacts (files).
5. End the run, which marks its final status (`FINISHED`, or `FAILED` if something broke).
6. Open the UI, or call a search API, to compare runs in a table or chart.

**A concrete failure mode:** a run that is started but never explicitly ended stays in the
`RUNNING` state forever — an **orphaned run**. This happens in real projects when a training
or evaluation script raises an exception between logging a metric and reaching the `end_run()`
(or, with the real `mlflow.start_run()` context manager, when a crash or a killed process skips
the `__exit__` that would normally close it) call lower down, or when a notebook cell is
re-run without the previous run ever finishing. The run still has whatever metrics it managed
to log before the failure — including, sometimes, a metric that looks *better* than any
finished run, because it was computed on a partial or stale evaluation. If your "pick the best
run" logic naively takes `max()` over every run in the experiment instead of filtering to
`status=FINISHED`, it will silently promote a run that never actually completed. The fix is the
same rule MLflow's own `mlflow.search_runs()` encourages: filter by status before comparing,
and treat any `RUNNING` run older than your longest real training job as a bug to investigate,
not a result to trust.

```mermaid
flowchart LR
  E[Experiment: rag-tuning] --> R1[Run 1: chunk 300]
  E --> R2[Run 2: chunk 500]
  E --> R3[Run 3: chunk 800]
  R1 --> M[Compare metrics in UI]
  R2 --> M
  R3 --> M
```

### Worked example
You want to pick a chunk size for a RAG app. You try three sizes on the same 100 test questions. Each try is one run, and you log one parameter and one metric. These are the demo's made-up scores:

| Run | Parameter `chunk_size` | Metric `hit_rate` |
|---|---|---|
| 1 | 300 | 0.71 |
| 2 | 500 | 0.82 |
| 3 | 800 | 0.76 |

The highest hit rate is 0.82, so run 2 wins. The runnable sketch below is a stdlib-only
simulation of MLflow's real tracking API shape (`log_param`, `log_metric`, `log_artifact`,
`start_run`/`end_run`, a `search_runs`/`best_run` query) — it is not the real `mlflow` package,
there is no tracking server and nothing is written to an `mlruns` folder. Full source:
[`07-production-ai/code/mlflow_tracker_demo.py`](../code/mlflow_tracker_demo.py), tests in
[`test_mlflow_tracker_demo.py`](../code/test_mlflow_tracker_demo.py).

I ran `python 07-production-ai/code/mlflow_tracker_demo.py`. Real, unedited output:

```text
=== three tuning runs (all properly ended) ===
run 1: status=FINISHED params={'chunk_size': 300} metrics={'hit_rate': 0.71}
run 2: status=FINISHED params={'chunk_size': 500} metrics={'hit_rate': 0.82}
run 3: status=FINISHED params={'chunk_size': 800} metrics={'hit_rate': 0.76}
best run: 2 params={'chunk_size': 500} metrics={'hit_rate': 0.82}

=== one run never ended (orphaned RUNNING state) ===
run 4: status=FINISHED params={'chunk_size': 300} metrics={'hit_rate': 0.71}
run 5: status=FINISHED params={'chunk_size': 500} metrics={'hit_rate': 0.82}
run 6: status=RUNNING params={'chunk_size': 999} metrics={'hit_rate': 0.99}
naive max() over ALL runs picks: run 6 (status=RUNNING, hit_rate=0.99)
best_run(status=FINISHED) picks: run 5 (status=FINISHED, hit_rate=0.82)
```

Reading the second block: run 6 was started but never ended (its `chunk_size=999` and
`hit_rate=0.99` are deliberately implausible so you can spot the problem). A naive `max()` over
every run in the experiment picks run 6 because 0.99 is the highest number — but that run never
finished, so the 0.99 is not trustworthy. Filtering to `status="FINISHED"` before comparing
correctly falls back to run 5's real result, 0.82. This is exactly the discipline `end_run()`
(or the real `with mlflow.start_run():` context manager, which calls it for you automatically
even on an exception) exists to protect.

## Code example
See the full runnable simulation above and in
[`07-production-ai/code/mlflow_tracker_demo.py`](../code/mlflow_tracker_demo.py) (stdlib only,
run with `python mlflow_tracker_demo.py`). It is a simplified model of MLflow's real tracking
API, not MLflow itself — there is no `mlflow` import and no tracking server involved. The core
`Experiment`/`Run` shape:

```python
class Run:
    def __init__(self, experiment_name):
        self.params, self.metrics, self.artifacts = {}, {}, []
        self.status = "RUNNING"

    def log_param(self, k, v): self.params[k] = v
    def log_metric(self, k, v): self.metrics[k] = v
    def end_run(self, status="FINISHED"): self.status = status


class Experiment:
    def __init__(self, name): self.name, self.runs = name, []

    def start_run(self):
        run = Run(self.name)
        self.runs.append(run)
        return run

    def best_run(self, metric_key, status="FINISHED"):
        candidates = [r for r in self.runs if r.status == status and metric_key in r.metrics]
        return max(candidates, key=lambda r: r.metrics[metric_key]) if candidates else None
```

### In real projects
`pip install mlflow`, then:

```python
import mlflow

mlflow.set_experiment("rag-tuning")

for chunk_size in (300, 500, 800):
    with mlflow.start_run():
        mlflow.log_param("chunk_size", chunk_size)
        score = evaluate_pipeline(chunk_size)        # your function
        mlflow.log_metric("hit_rate", score)
```
Run `mlflow ui` and open the address it prints to compare runs. By default results are stored in a local `mlruns` folder; teams usually point to a shared tracking server. See the [MLflow docs](https://mlflow.org/docs/latest/).

## When to use it / when not to
- Use it to compare chunk sizes, embedding models, prompts and retrieval settings with real numbers.
- Use it when you train or fine-tune models and need a registry.
- For a handful of experiments, a spreadsheet works. Do not add a server you will not maintain.
- For per-request production debugging, use tracing (topics 8 and 13).

## Common mistakes
- Logging metrics but not the parameters, so you cannot reproduce the run.
- Changing the evaluation set between runs, which makes comparisons meaningless.
- Not logging the code version (Git commit) or prompt version.
- Running a tracking server with no access control on a public address.
- Chasing tiny score differences on a very small eval set.
- Forgetting to end a run (orphaned `RUNNING` state), then comparing runs without filtering
  by status, which can silently promote an incomplete result.

## Recap

**If you remember only three things:**
- A run is one try. You log its parameters (inputs you chose) and its metrics (numbers you measured).
- Logging both lets you compare runs and reproduce the best one.
- Compare on the same eval set, or the comparison means nothing.

## Interview questions
**1. Parameter vs metric?**
<details><summary>Answer</summary>A parameter is an input you choose. A metric is a measured result.</details>

**2. Why track experiments?**
<details><summary>Answer</summary>To compare options fairly and reproduce the best result later.</details>

**3. How would you use MLflow for RAG?**
<details><summary>Answer</summary>Log chunk size, embedding model, top-k and prompt version as parameters, and retrieval hit rate and answer quality scores as metrics, on a fixed eval set.</details>

## Go deeper
- [MLflow documentation](https://mlflow.org/docs/latest/)

**Prev:** [08-langsmith.md](08-langsmith.md) · **Next:** [10-prompt-versioning.md](10-prompt-versioning.md) · **Back to phase:** [Phase 7](../README.md)
