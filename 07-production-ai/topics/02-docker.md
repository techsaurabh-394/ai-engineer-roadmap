# Docker
> **Level:** Beginner · **Reading time:** 9 min · **Phase:** 7 — Production AI

**In one line:** Docker packs your app and everything it needs into an image that runs the same way on any machine.

**Before you start:** [FastAPI for AI](01-fastapi-for-ai.md). It helps to know what a web API is and what `requirements.txt` lists.

## Explain it like I'm new
Think of a lunchbox. You pack the food, the fork and the napkin. Wherever you open it, you get the same meal. "It works on my laptop" stops being a problem because the laptop's Python version no longer matters.

An **image** is the read-only package (your code, Python, libraries). A **container** is a running copy of an image. A **Dockerfile** is the recipe that builds the image. A **registry** (Docker Hub, GitHub Container Registry) stores images so servers can pull them.

Images are built in **layers**. Each Dockerfile instruction makes a layer. Docker caches layers, so if nothing changed in a step, it reuses the old layer. That is why order matters: copy `requirements.txt` and install packages *before* copying your code. Your code changes often; dependencies rarely.

**Words to know:**
-

<!-- anim:02-docker -->
## Watch it
![Docker: Pack the app and everything it needs into an image.](../../assets/anim/02-docker.svg)

*It plays on a loop. Read the caption in the box, one step at a time. Want to go at your own pace? [Step through it with Previous and Next](https://techsaurabh-394.github.io/ai-engineer-roadmap/#02-docker).*

## How it works
1. Write a `Dockerfile`.
2. `docker build -t rag-api:1.0 .` builds the image.
3. `docker run -p 8000:8000 --env-file .env rag-api:1.0` starts a container.
4. Push the image to a registry; your server or Kubernetes pulls it.

```text
Dockerfile step            Layer cached until...
FROM python:3.12-slim      base image changes
COPY requirements.txt      requirements.txt changes
RUN pip install ...        (reruns only if the line above changed)
COPY . .                   any code file changes   <- changes most often, goes last
```

**A concrete failure mode:** a real project that starts with the recommended order can still reintroduce the slow-rebuild problem later without anyone noticing, usually by adding a new `COPY` line in the wrong spot. For example, a team adds `COPY config/ /app/config/` right after `FROM` so a later `RUN` step can read a config file during the build — but now *every* build invalidates that `COPY config/`, and because it comes before `COPY requirements.txt`, it also invalidates the dependency-install layer on every commit, even commits that only touch application code and never touch `config/`. The fix is the same rule applied again: order Dockerfile instructions from least-often-changing to most-often-changing, and put each new `COPY`/`ADD` as late as its actual dependents require, not wherever is convenient to write. `docker build --progress=plain` (or `docker history <image>`) shows which layers actually rebuilt on your last build, which is the fastest way to catch an instruction that crept earlier than it needs to be.

### Worked example
You build the Dockerfile above for the first time. Every step runs, and each result is saved as a layer.

You then edit only `main.py` and rebuild:
1. `FROM python:3.12-slim`: nothing changed, so the layer is reused.
2. `COPY requirements.txt .`: the file is the same, so it is reused.
3. `RUN pip install ...`: its input is unchanged, so it is reused. This is the slow step you just skipped.
4. `COPY . .`: your code changed, so this layer and everything after it rebuild.

If `COPY . .` came first, step 4's change would invalidate the `pip install` layer too, and every edit would reinstall all packages. The runnable sketch below is a stdlib-only simulation of exactly this: it is not Docker itself (no `docker` binary, no daemon, no real image), but it hashes each instruction's content the same way the real Docker build cache does, and it reproduces the one rule that matters most and is easiest to forget: **once a layer rebuilds, every layer after it rebuilds too, even if that later layer's own content never changed.** Full source: [`07-production-ai/code/docker_layer_cache_demo.py`](../code/docker_layer_cache_demo.py), tests in [`test_docker_layer_cache_demo.py`](../code/test_docker_layer_cache_demo.py).

It builds two Dockerfiles twice each — once with dependencies before code (the recommended order) and once with code before dependencies (the common mistake) — then edits only the "code" step and rebuilds, to compare how many layers survive.

```python
class LayerCache:
    def __init__(self):
        self._hashes = {}

    def hash_of(self, content):
        return hashlib.sha256(content.encode()).hexdigest()

    def build(self, steps):
        results = []
        chain_broken = False
        for name, content in steps:
            h = self.hash_of(content)
            if not chain_broken and self._hashes.get(name) == h:
                results.append((name, "cached"))
            else:
                self._hashes[name] = h
                results.append((name, "rebuilt"))
                chain_broken = True  # everything after a rebuild also rebuilds
        return results
```

I ran `python 07-production-ai/code/docker_layer_cache_demo.py`. Real, unedited output (second-build lines shown; the first, cold-cache build rebuilds all four steps in both scenarios):

```text
=== dependencies-first (good): second build (after editing only the code) ===
 cached  FROM
 cached  COPY requirements.txt
 cached  RUN pip install
rebuilt  COPY . .
dependencies-first (good): 3/4 layers reused on rebuild

=== code-first (bad): second build (after editing only the code) ===
 cached  FROM
rebuilt  COPY . .
rebuilt  COPY requirements.txt
rebuilt  RUN pip install
code-first (bad): 1/4 layers reused on rebuild

Same code edit, same dependencies: good order reused 3 layers, bad order reused 1 layer(s).
```

Reading the bad-order trace: `COPY requirements.txt` and `RUN pip install` did not change one byte between the two builds, yet both show `rebuilt`. That is the cascade rule in action — because `COPY . .` sits earlier in the file and its content changed, the cache treats every step after it as invalidated too, regardless of whether those steps' own inputs are identical. This is exactly why "copy dependencies first" is not a style preference; it is the difference between a multi-minute `pip install` rerunning on every commit or never rerunning at all until `requirements.txt` itself changes.

## Code example
See the full runnable simulation above and in [`07-production-ai/code/docker_layer_cache_demo.py`](../code/docker_layer_cache_demo.py) (stdlib only, run with `python docker_layer_cache_demo.py`). It is a simplified model of Docker's real build-cache mechanism, not Docker itself — there is no actual image built and no `docker` binary involved.

### In real projects
A Dockerfile for a Python API: slim base, dependencies first, non-root user.

```dockerfile
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# 1. dependencies first: this layer is cached until requirements.txt changes
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 2. then the code
COPY . .

# 3. do not run as root
RUN useradd --create-home appuser
USER appuser

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

Add a `.dockerignore` file listing `.git`, `.env`, `__pycache__` and `.venv` so secrets and junk never enter the image. Never `COPY` your `.env` into an image. Pass secrets at run time. See the [Docker docs](https://docs.docker.com/).

## When to use it / when not to
- Use it for every service you deploy, and for local databases (Redis, Postgres) via Docker Compose.
- Pin versions (`python:3.12-slim`, pinned `requirements.txt`) for repeatable builds.
- Large local models can make images many gigabytes. Consider mounting model files as a volume or downloading at startup.
- GPU workloads need extra setup (a GPU-enabled runtime). Check the docs for your platform.

## Common mistakes
- `COPY . .` before installing requirements. Every code edit reinstalls all packages.
- Running as root.
- Baking API keys into the image.
- Using the `latest` tag in production. You cannot tell what version is running.
- Forgetting `--host 0.0.0.0`, so the app is unreachable from outside the container.

## Recap

**If you remember only three things:**
- An image is the package; a container is a running copy of it.
- Docker reuses cached layers, so put rarely-changing steps (dependencies) before often-changing ones (code).
- Never put secrets in the image. Pass them at run time.

## Interview questions
**1. Image vs container?**
<details><summary>Answer</summary>An image is the packaged, read-only template. A container is a running instance of it.</details>

**2. Why copy requirements.txt before the code?**
<details><summary>Answer</summary>Layer caching. Dependencies are reinstalled only when requirements change, which makes rebuilds fast.</details>

**3. How do you pass an API key to a container safely?**
<details><summary>Answer</summary>At run time through environment variables or a secrets manager, never inside the image or the repo.</details>

## Go deeper
- [Docker documentation](https://docs.docker.com/)

**Prev:** [01-fastapi-for-ai.md](01-fastapi-for-ai.md) · **Next:** [03-kubernetes.md](03-kubernetes.md) · **Back to phase:** [Phase 7](../README.md)
