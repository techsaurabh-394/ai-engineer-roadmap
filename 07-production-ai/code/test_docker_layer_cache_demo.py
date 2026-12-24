import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from docker_layer_cache_demo import (
    BAD_V1,
    BAD_V2,
    GOOD_V1,
    GOOD_V2,
    LayerCache,
    reused_count,
    run_scenario,
)


def test_cold_cache_rebuilds_every_layer():
    cache = LayerCache()
    results = cache.build(GOOD_V1)
    assert [status for _, status in results] == ["rebuilt"] * 4


def test_good_order_reuses_three_of_four_layers_on_code_only_change():
    cache = LayerCache()
    cache.build(GOOD_V1)
    second = cache.build(GOOD_V2)
    assert [status for _, status in second] == ["cached", "cached", "cached", "rebuilt"]
    assert reused_count(second) == 3


def test_bad_order_reuses_only_one_of_four_layers_on_code_only_change():
    cache = LayerCache()
    cache.build(BAD_V1)
    second = cache.build(BAD_V2)
    # COPY . . comes right after FROM, so its rebuild cascades into every later step even
    # though requirements.txt and the pip install command never changed.
    assert [status for _, status in second] == ["cached", "rebuilt", "rebuilt", "rebuilt"]
    assert reused_count(second) == 1


def test_invalidation_cascades_forward_not_backward():
    cache = LayerCache()
    cache.build(BAD_V1)
    second = cache.build(BAD_V2)
    names_rebuilt = [name for name, status in second if status == "rebuilt"]
    assert "FROM" not in names_rebuilt
    assert "COPY . ." in names_rebuilt
    assert "RUN pip install" in names_rebuilt


def test_run_scenario_returns_second_build_results():
    result = run_scenario("t", GOOD_V1, GOOD_V2)
    assert len(result) == 4


def test_identical_rebuild_reuses_every_layer():
    cache = LayerCache()
    cache.build(GOOD_V1)
    second = cache.build(GOOD_V1)
    assert reused_count(second) == 4
