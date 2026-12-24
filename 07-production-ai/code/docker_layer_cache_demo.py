"""A minimal simulation of Docker's real image-layer caching mechanism, stdlib only.

This is NOT actually running Docker (no `docker` binary, no daemon, no real image is built).
It models the one real, documented mechanic that makes Dockerfile instruction order matter:
Docker hashes each instruction's inputs, reuses a layer when the hash is unchanged, and -- this
is the part people forget -- once ANY layer in the chain rebuilds, every layer AFTER it rebuilds
too, even if that later layer's own inputs did not change. That "invalidation cascades forward"
rule is exactly what this module reproduces with `hashlib.sha256` standing in for Docker's content
hashing and a plain dict standing in for Docker's on-disk layer cache.

Run:  python docker_layer_cache_demo.py
"""

import hashlib


class LayerCache:
    """Stand-in for Docker's on-disk layer cache: step name -> content hash of its last build."""

    def __init__(self):
        self._hashes = {}

    def hash_of(self, content):
        return hashlib.sha256(content.encode()).hexdigest()

    def build(self, steps):
        """Build an image from `steps` (list of (instruction_name, content) pairs).

        Returns a list of (instruction_name, "cached"|"rebuilt"). Mirrors real Docker: a step is
        cached only if its content hash matches AND every step before it was also cached. The
        first rebuild in the chain invalidates everything that follows, regardless of whether
        those later steps' own content changed.
        """
        results = []
        chain_broken = False
        for name, content in steps:
            h = self.hash_of(content)
            if not chain_broken and self._hashes.get(name) == h:
                results.append((name, "cached"))
            else:
                self._hashes[name] = h
                results.append((name, "rebuilt"))
                chain_broken = True
        return results


def reused_count(results):
    return sum(1 for _, status in results if status == "cached")


# -- Scenario A: dependencies-first Dockerfile (the recommended order) ----------------------

GOOD_V1 = [
    ("FROM", "python:3.12-slim"),
    ("COPY requirements.txt", "fastapi\nuvicorn"),
    ("RUN pip install", "fastapi\nuvicorn"),
    ("COPY . .", "app.py contents v1"),
]

GOOD_V2 = [
    ("FROM", "python:3.12-slim"),
    ("COPY requirements.txt", "fastapi\nuvicorn"),  # unchanged
    ("RUN pip install", "fastapi\nuvicorn"),  # unchanged
    ("COPY . .", "app.py contents v2 -- fixed a bug"),  # only this changed
]

# -- Scenario B: code-first Dockerfile (the common mistake) ----------------------------------

BAD_V1 = [
    ("FROM", "python:3.12-slim"),
    ("COPY . .", "app.py contents v1"),
    ("COPY requirements.txt", "fastapi\nuvicorn"),
    ("RUN pip install", "fastapi\nuvicorn"),
]

BAD_V2 = [
    ("FROM", "python:3.12-slim"),
    ("COPY . .", "app.py contents v2 -- fixed a bug"),  # changes first in the chain
    ("COPY requirements.txt", "fastapi\nuvicorn"),  # unchanged content, but comes AFTER a rebuild
    ("RUN pip install", "fastapi\nuvicorn"),  # unchanged content, but comes AFTER a rebuild
]


def run_scenario(label, v1_steps, v2_steps):
    cache = LayerCache()
    first_build = cache.build(v1_steps)
    second_build = cache.build(v2_steps)
    print(f"=== {label}: first build (cold cache) ===")
    for name, status in first_build:
        print(f"{status:>7}  {name}")
    print(f"=== {label}: second build (after editing only the code) ===")
    for name, status in second_build:
        print(f"{status:>7}  {name}")
    print(f"{label}: {reused_count(second_build)}/{len(second_build)} layers reused on rebuild\n")
    return second_build


if __name__ == "__main__":
    good = run_scenario("dependencies-first (good)", GOOD_V1, GOOD_V2)
    bad = run_scenario("code-first (bad)", BAD_V1, BAD_V2)
    print(
        f"Same code edit, same dependencies: good order reused {reused_count(good)} layers, "
        f"bad order reused {reused_count(bad)} layer(s)."
    )
