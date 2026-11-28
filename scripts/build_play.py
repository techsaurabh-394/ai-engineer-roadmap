#!/usr/bin/env python3
"""Builds /play/: AI On-Call, the incident game (standard library only).

The game is plain HTML, CSS and JavaScript from scripts/site/play/. Incidents are defined in incidents.js and are
deterministic simulations, so there is no model to call and no server to run. Progress is saved in the visitor's browser.
The page has real text for search engines and screen readers; the scripts add the game on top.
It carries no ads: AdSense policy warns against ads near game windows and buttons, because they lead to
accidental clicks.

Called by build_site.py. To add an incident, add one object to scripts/site/play/incidents.js: the hub, the terminal,
the tests (scripts/test_play.py) and this page pick it up.
"""
import html
import json
import os
import pathlib
import shutil

SRC = pathlib.Path(__file__).resolve().parent / "site" / "play"
TITLE = "AI On-Call: a free game where you debug failing AI systems"
DESC = ("You are the on-call AI engineer. A chatbot is giving wrong answers, an agent is burning the budget. "
        "Read the logs, trace the requests, change the config and deploy the fix. Free, in the browser, no sign-up.")

BODY = """<a class="skip" href="#main">Skip to the content</a>
<header class="topbar">
<a class="brand" href="../"><span class="logo" aria-hidden="true">AI</span><span><span class="name-long">AI Engineer </span>Roadmap</span></a>
<nav class="topnav" aria-label="Sections"><a href="../">Lessons</a><a href="../#topics">Topics</a><a href="../#roadmap">Roadmap</a><a href="./" aria-current="page">Play</a><a href="../quiz/">Quiz</a><a href="../learn/">Articles</a></nav>__PARENT__
<span class="grow"></span>
<button id="theme" class="icon-btn" type="button" aria-label="Change theme"></button>
<a class="icon-btn" href="__REPO__" rel="noopener"><span class="name-long">GitHub</span><span class="sr-only">repository</span></a>
</header>
<main id="main" class="play" tabindex="-1">

<section class="hub" id="hub">
<div class="hub-head">
<div class="hub-intro">
<h1>AI On-Call</h1>
<p>You are the on-call AI engineer and something in production just broke. Read the logs, trace the failing requests through the pipeline, find the real causes, and deploy a fix that brings every service level back to green. Fewer commands and a lower bill rank higher.</p>
<div class="acts"><a class="pbtn" href="#/drill">Start the 2-minute drill</a><button class="pbtn quiet" type="button" data-help>How to play</button></div>
<ol class="steps3"><li><code>logs</code> and <code>trace</code> show what is failing and where</li><li><code>set</code> and <code>replay</code> stage a fix and test it</li><li><code>deploy</code> ships it once every target is green</li></ol>
</div>
<aside class="me" aria-label="Your progress">
<div><div class="rank" id="hub-rank">Intern</div><div class="xp" id="hub-xp">0 XP</div></div>
<div><div class="xpbar"><b id="hub-bar" style="width:0"></b></div><div class="next" id="hub-next"></div></div>
<div class="me-stats"><div><b id="hub-res">0</b><span>incidents resolved</span></div><div><b id="hub-bn">0</b><span>badges earned</span></div></div>
<div class="streak"><b id="hub-streak">0</b><span id="hub-streak-w">day streak</span></div>
<small>Saved in this browser only. Accounts, public profiles and the leaderboard are on the way.</small>
</aside>
</div>
<h2>Incidents</h2>
<div class="inc-list" id="hub-list"><noscript><p>The game needs JavaScript. Every topic it covers is also a plain article in the <a href="../learn/">lesson list</a>.</p></noscript></div>
<h2>Badges <small id="hub-badge-n"></small></h2>
<div class="badge-shelf" id="hub-badges"></div>
<p class="hub-note">Every incident is a fixed simulation with teaching numbers, not a real model, so the same fix always gives the same result. The failures are real ones, and each is explained in a lesson of this roadmap.</p>
</section>

<section id="game" hidden>
<h1 class="sr-only" id="gh1">AI On-Call</h1>
<div class="gbar"><a class="back" href="#/">← All incidents</a><h2><i id="lamp"></i>AI On-Call</h2>
<div class="gclock"><span>On the incident for</span><b id="clock">00:00</b></div><div class="gclock"><span>Commands</span><b id="count">0</b></div>
<button class="ghelp" type="button" data-help aria-label="How to play">?</button></div>
<div class="ggrid">
<section class="term" aria-label="Terminal">
<div class="term-top"><b></b><b></b><b></b><span id="bot"></span></div>
<div class="out" id="out" role="log" aria-live="polite" tabindex="0"></div>
<div class="coach" id="coach" hidden><span class="n" id="coach-n"></span><div id="coach-text"></div></div>
<div class="chips" id="chips" aria-label="Suggested commands"></div>
<form class="in" id="form" autocomplete="off"><label for="cmd">$</label>
<input id="cmd" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="type a command, or tap one above" aria-label="Command"><button type="submit">Run</button></form>
</section>
<aside class="gside">
<div class="card ticket" id="ticket"><div class="id" id="tid"></div><h3 id="ttitle"></h3><p id="tstory"></p></div>
<div class="card"><h3>Service levels</h3><div class="slo" id="slo"></div><div class="staged" id="staged" hidden></div></div>
<div class="card optional"><h3>The pipeline</h3><div class="pipe" id="pipe"></div></div>
<div class="card optional"><p class="goal"><b>Your job:</b> find out why it is failing, change the settings, and deploy a fix that turns every service level green.</p></div>
</aside>
</div>
</section>
</main>

<div class="pwin" id="win" hidden><div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="win-h"></div></div>
<div class="pwin" id="help" hidden><div class="sheet help-sheet" role="dialog" aria-modal="true" aria-labelledby="help-h">
<h2 id="help-h">How to play</h2>
<p>Something in production is failing. You fix it from the terminal, the way an on-call engineer would.</p>
<ol>
<li><code>logs</code> lists the requests that are failing, with an id for each kind of failure.</li>
<li><code>trace 4812</code> follows one request through the pipeline and shows the stage where it went wrong.</li>
<li><code>set chunk_size 400</code> stages a change. Nothing is live yet. <code>config</code> lists every setting and its allowed values.</li>
<li><code>replay</code> tests your staged settings on the saved requests and shows which failures are fixed.</li>
<li><code>deploy</code> ships it. The release check blocks the deploy while any target is red.</li>
</ol>
<h3>Scoring</h3>
<p>Every command counts except <code>help</code>. Stay under par for 3 stars. A cheaper fix earns the Frugal badge, and resolving without <code>hint</code> earns Root cause.</p>
<h3>Tips</h3>
<p>Most incidents have more than one cause, so trace one request of each kind before you change anything. Turning every setting up rarely works: accuracy, speed and cost pull against each other. On a phone, tap the suggested commands above the input.</p>
<div class="row"><button class="pbtn" type="button" id="help-close">Got it</button><a class="pbtn quiet" href="#/drill">Start the drill</a></div>
</div></div>
"""


def env(name: str) -> str:
    v = os.environ.get(name, "").strip()
    return v.rstrip("/") if name in ("SITE_URL", "PARENT_SITE_URL") else v


def write(out: pathlib.Path, version: str, repo: str, favicon: str, theme_boot: str) -> str:
    """Writes play/index.html and assets/play/. Returns the sitemap path of the page."""
    dest = out / "assets" / "play"
    dest.mkdir(parents=True, exist_ok=True)
    for f in ("incidents.js", "engine.js", "play.css"):
        shutil.copyfile(SRC / f, dest / f)
    site = env("SITE_URL")  # no AdSense here: ads next to a game's controls invite accidental clicks (AdSense policy)
    parent_url, parent_name = env("PARENT_SITE_URL"), env("PARENT_SITE_NAME") or "Main site"
    parent = f'<a class="parent-pill" href="{html.escape(parent_url)}">← {html.escape(parent_name)}</a>' if parent_url else ""
    url = f"{site}/play/" if site else ""
    ld = {"@context": "https://schema.org", "@type": "WebApplication", "name": "AI On-Call", "url": url, "applicationCategory": "EducationalApplication",
          "operatingSystem": "Any (web browser)", "isAccessibleForFree": True, "description": DESC, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}}
    head = (
        '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n'
        f"<title>{html.escape(TITLE)}</title>\n<meta name=\"description\" content=\"{html.escape(DESC)}\">\n"
        '<meta name="color-scheme" content="light dark">\n<meta name="robots" content="index,follow,max-image-preview:large">\n'
        + (f'<link rel="canonical" href="{url}">\n<meta property="og:url" content="{url}">\n' if url else "")
        + f'<meta property="og:type" content="website">\n<meta property="og:title" content="{html.escape(TITLE)}">\n<meta property="og:description" content="{html.escape(DESC)}">\n'
        f'<meta name="twitter:card" content="summary">\n<link rel="icon" href="{favicon}">\n{theme_boot}\n'
        f'<link rel="preload" href="../assets/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossorigin>\n'
        + "".join(f'<link rel="stylesheet" href="../assets/{c}?v={version}">\n' for c in ("theme.css", "design.css", "play/play.css"))
        + (('<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script>\n") if url else "")
        + "</head>\n<body>\n")
    scripts = "".join(f'<script src="../assets/{s}?v={version}" defer></script>\n' for s in ("shared.js", "play/incidents.js", "play/engine.js"))
    page = head + BODY.replace("__REPO__", html.escape(repo)).replace("__PARENT__", parent) + scripts + "</body></html>\n"
    (out / "play").mkdir(parents=True, exist_ok=True)
    (out / "play" / "index.html").write_text(page, encoding="utf-8")
    print(f"play: AI On-Call -> {out / 'play'}")
    return "play/"
