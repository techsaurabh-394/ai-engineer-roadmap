# AI On-Call: how the game works and how to add an incident

AI On-Call is the game at `/play/`. The player is the on-call AI engineer: they read logs, trace failing requests, change
settings and deploy a fix. It is plain HTML, CSS and JavaScript with no dependencies and no server.

| File | What it holds |
|---|---|
| `scripts/site/play/incidents.js` | every incident: settings, the simulation, logs, traces, hints, the postmortem |
| `scripts/site/play/engine.js` | the hub, the terminal, the coach, badges, XP, streak, sharing |
| `scripts/site/play/play.css` | styles (uses the site's design tokens, so light and dark just work) |
| `scripts/build_play.py` | writes `_site/play/index.html` and copies the three files above |
| `scripts/test_play.py` | checks that every incident is a fair puzzle |

## An incident is a deterministic simulation

`evaluate(config)` returns the service levels for a config. The same config always gives the same numbers, so a score can
be checked by replaying the player's commands. Nothing calls a model. The numbers are teaching values, like the labs.

## Add an incident

Add one object to `INCIDENTS` in `incidents.js`, copying the shape of `rag` or `agent`:

- `id`, `code`, `sev`, `bot`, `title`, `story`, `stages` (the pipeline shown on the dashboard)
- `keys`: every setting and its allowed values. `prod`: the broken starting config.
- `metrics`: the service levels, each with a target and a direction (`min` or `max`)
- `evaluate(c)`: returns the metric values, plus `groups` (one line per kind of failure, shown by `replay`)
- `logs` and `traces`: what `logs` and `trace <id>` print. A trace takes the staged config, so the player can see a fix working.
- `hints`, `postmortem(c)`, `par` (commands for 3 and 2 stars), `frugal` (cost for the Frugal badge), `xp`

Then run:

```bash
python -m pytest scripts/test_play.py -q
python scripts/build_site.py
```

The tests fail if the incident starts green, has no winning config, can be won by changing fewer than three settings,
has a single answer, is too easy (more than 35% of configs win), or if 3 stars cannot be reached.

## Design rules

1. **Evidence, not answers.** A trace shows what happened. It never says which setting to change.
2. **Several causes.** One fix must not be enough.
3. **Trade-offs.** Accuracy, speed and cost pull against each other, so "turn everything up" must fail.
4. **Real failure modes only.** Each incident should map to lessons in this repo.
