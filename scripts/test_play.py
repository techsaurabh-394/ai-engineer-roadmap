"""AI On-Call (scripts/site/play/): every incident must be a fair puzzle.

The incidents are JavaScript, so these tests run them under node, like the parity tests. They check that each incident
starts broken, can be fixed, cannot be fixed by a shortcut, and that par is reachable. Run with pytest."""
import json
import os
import pathlib
import shutil
import subprocess

import pytest

HERE = pathlib.Path(__file__).resolve().parent
NODE = shutil.which("node")
CHECK = r"""
const P = require(process.argv[process.argv.length - 1]); const out = [];
for (const inc of P.incidents) {
  const keys = Object.keys(inc.keys), all = [];
  (function rec(i, c) { if (i === keys.length) { all.push({ ...c }); return; } for (const v of inc.keys[keys[i]]) { c[keys[i]] = v; rec(i + 1, c); } })(0, {});
  const changed = c => keys.filter(k => c[k] !== inc.prod[k]).length, good = all.filter(c => P.green(inc, inc.evaluate(c)));
  const minChanges = Math.min(...good.map(changed)), start = inc.evaluate(inc.prod), again = inc.evaluate({ ...inc.prod });
  const traces = Object.keys(inc.traces).map(id => ({ id, lines: inc.traces[id].body(inc.prod).length, stage: inc.traces[id].stage }));
  out.push({ id: inc.id, code: inc.code, configs: all.length, good: good.length, minChanges, startGreen: P.green(inc, start), deterministic: JSON.stringify(start) === JSON.stringify(again),
    prodValid: keys.every(k => inc.keys[k].includes(inc.prod[k])), groups: start.groups.length, hints: inc.hints.length, postmortem: inc.postmortem(inc.prod).length, par: inc.par,
    stages: inc.stages, traces, logIds: inc.logs.rows.map(r => r[0]), metricKeys: inc.metrics.map(m => m.k), startKeys: Object.keys(start),
    tutorial: (inc.tutorial || []).map(t => t.expect), frugalReachable: inc.frugal === null ? null : good.some(c => inc.evaluate(c).cost <= inc.frugal), stars: [P.stars(inc, 1), P.stars(inc, inc.par.three + 1), P.stars(inc, inc.par.two + 1)] });
}
console.log(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def incidents():
    if not NODE:
        if os.environ.get("CI"):
            pytest.fail("node is required in CI for the game tests")
        pytest.skip("node is not installed")
    res = subprocess.run([NODE, "-e", CHECK, str(HERE / "site" / "play" / "incidents.js")], capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def test_there_is_a_guided_drill_and_real_incidents(incidents):
    ids = [i["id"] for i in incidents]
    assert ids[0] == "drill" and len(ids) >= 3 and len(set(ids)) == len(ids)
    assert len({i["code"] for i in incidents}) == len(incidents)


def test_every_incident_starts_broken_and_can_be_fixed(incidents):
    for i in incidents:
        assert not i["startGreen"], f"{i['code']} is already green"
        assert i["good"] >= 1, f"{i['code']} has no winning config"
        assert i["prodValid"] and i["deterministic"]


def test_real_incidents_have_no_shortcut_and_more_than_one_answer(incidents):
    for i in incidents[1:]:
        assert i["minChanges"] >= 3, f"{i['code']} can be fixed by changing {i['minChanges']} settings"
        assert i["good"] >= 2, f"{i['code']} has a single answer"
        assert i["good"] / i["configs"] < 0.35, f"{i['code']} is too easy: {i['good']} of {i['configs']} configs win"


def test_par_is_reachable_and_stars_fall_as_commands_rise(incidents):
    for i in incidents:
        assert i["minChanges"] + 1 <= i["par"]["three"] < i["par"]["two"], f"{i['code']}: 3 stars must be possible"
        assert i["stars"] == [3, 2, 1]


def test_logs_traces_and_the_dashboard_line_up(incidents):
    for i in incidents:
        assert i["logIds"] and all(t in [x["id"] for x in i["traces"]] for t in i["logIds"]), f"{i['code']}: a logged id has no trace"
        assert all(t["lines"] >= 3 and t["stage"] in i["stages"] for t in i["traces"])
        assert all(k in i["startKeys"] for k in i["metricKeys"]) and i["groups"] >= 1
        assert i["hints"] >= 2 and i["postmortem"] >= 2


def test_the_drill_is_a_complete_guided_run(incidents):
    drill = incidents[0]
    assert drill["tutorial"][0] == "logs" and drill["tutorial"][-1] == "deploy" and "replay" in drill["tutorial"]
    assert any(step.startswith("trace ") for step in drill["tutorial"]) and any(step.startswith("set ") for step in drill["tutorial"])
    assert len(drill["tutorial"]) <= drill["par"]["three"]


def test_the_frugal_badge_can_be_earned(incidents):
    assert all(i["frugalReachable"] in (None, True) for i in incidents)


def test_the_built_page_links_the_game_and_ships_its_files(tmp_path):
    import build_play
    path = build_play.write(tmp_path, "t", "https://github.com/x/y", "data:,", "")
    page = (tmp_path / "play" / "index.html").read_text(encoding="utf-8")
    assert path == "play/" and page.count("<h1>") == 1 and "AI On-Call" in page
    for f in ("incidents.js", "engine.js", "play.css"):
        assert (tmp_path / "assets" / "play" / f).exists() and f in page
    assert 'id="out"' in page and 'id="coach"' in page and 'id="help"' in page and "<noscript>" in page


def test_the_game_page_carries_no_ads(tmp_path, monkeypatch):
    """Ads next to a game's controls invite accidental clicks, which AdSense policy forbids."""
    import build_play
    monkeypatch.setenv("ADSENSE_CLIENT", "ca-pub-1234")
    build_play.write(tmp_path, "t", "https://github.com/x/y", "data:,", "")
    assert "adsbygoogle" not in (tmp_path / "play" / "index.html").read_text(encoding="utf-8")
