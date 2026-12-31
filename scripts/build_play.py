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
DESC = ("Free browser game: a chatbot gives wrong answers and an AI agent burns the budget. Follow the request, find the broken part and repair it. No sign-up.")

BODY = """<a class="skip" href="#main">Skip to the content</a>
<header class="topbar">
<a class="brand" href="../"><span class="logo" aria-hidden="true">AI</span><span><span class="name-long">AI Engineer </span>Roadmap</span></a>
<nav class="topnav" aria-label="Sections"><a href="../">Lessons</a><a href="../#topics">Topics</a><a href="../#roadmap">Roadmap</a><a href="./" aria-current="page">Play</a><a href="../quiz/">Quiz</a><a href="../learn/">Articles</a></nav>__PARENT__
<span class="grow"></span>
<a class="icon-btn acct-btn" href="../dashboard/" data-acct><span class="acct-ava" aria-hidden="true"></span><span class="acct-label">Log in</span></a>
<button id="theme" class="icon-btn" type="button" aria-label="Change theme"></button>
<a class="icon-btn" href="__REPO__" rel="noopener"><span class="name-long">GitHub</span><span class="sr-only">repository</span></a>
</header>
<main id="main" class="play" tabindex="-1">

<section class="hub" id="hub">
<div class="hub-head">
<div class="hub-intro">
<h1>AI On-Call</h1>
<p>You are the on-call AI engineer and something in production just broke. Follow a request through the system, find the place where it goes wrong, and repair it. You need no code. Fewer moves and a lower bill rank higher.</p>
<div class="acts"><a class="pbtn" href="#/drill">Start the 2-minute drill</a><button class="pbtn quiet" type="button" data-help>How to play</button></div>
<ol class="steps3"><li>Look: which requests fail, and where?</li><li>Change a setting and test it</li><li>Put it live when everything is green</li></ol>
</div>
<aside class="me" aria-label="Your progress">
<div class="me-who"><span class="acct-ava big ghost">?</span><div><b>Guest engineer</b><span>Progress saved in this browser only</span></div></div>
<div><div class="rank" id="hub-rank">Intern</div><div class="xp" id="hub-xp">0 XP</div></div>
<div><div class="xpbar"><b id="hub-bar" style="width:0"></b></div><div class="next" id="hub-next"></div></div>
<div class="me-stats"><div><b id="hub-res">0</b><span>incidents resolved</span></div><div><b id="hub-bn">0</b><span>badges earned</span></div></div>
<div class="streak"><b id="hub-streak">0</b><span id="hub-streak-w">day streak</span></div>
<small class="me-note" data-account-note><button type="button" class="linkish" data-login>Log in with your email</button> to keep your XP, badges and streak on every device.</small>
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
<div class="gmain">
<div class="walk gwalk"><div class="w-stage"><div class="w-pic" id="gpic"></div><p class="r-tip">Click a station to see what it does. Drag to turn.</p></div></div>
<div class="coach" id="coach" hidden><span class="n" id="coach-n"></span><div id="coach-text"></div></div>
<section class="term" aria-label="What you found">
<div class="term-top"><strong>What you found</strong><span id="bot"></span></div>
<div class="out" id="out" role="log" aria-live="polite" tabindex="0"></div>
<details class="typing"><summary>Type commands instead</summary>
<div class="chips" id="chips" aria-label="Suggested commands"></div>
<form class="in" id="form" autocomplete="off"><label for="cmd">$</label>
<input id="cmd" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="type a command, or tap one above" aria-label="Command"><button type="submit">Run</button></form></details>
</section>
</div>
<aside class="gside">
<div class="card ticket" id="ticket"><div class="id" id="tid"></div><h3 id="ttitle"></h3><p id="tstory"></p></div>
<div class="card"><h3>Must be green before you are done</h3><div class="slo" id="slo"></div></div>
<div class="card desk" id="desk"></div>
<div class="staged" id="staged" hidden></div>
</aside>
</div>
</section>
</main>

<div class="pwin" id="win" hidden><div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="win-h"></div></div>
<div class="pwin" id="help" hidden><div class="sheet help-sheet" role="dialog" aria-modal="true" aria-labelledby="help-h">
<h2 id="help-h">How to play</h2>
<p>An AI system is failing, and you repair it. You need no code. Every button also has a command that you can type.</p>
<ol>
<li><b>Look.</b> See which requests fail. (<code>logs</code>)</li>
<li><b>Follow one.</b> Watch it travel through the system and see where it goes wrong. (<code>trace 4812</code>)</li>
<li><b>Change a setting.</b> Nothing is live yet. (<code>set chunk_size 400</code>)</li>
<li><b>Test it.</b> Your change is tried on the saved requests. (<code>replay</code>)</li>
<li><b>Put it live.</b> This works only when every value is green. (<code>deploy</code>)</li>
</ol>
<h3>Scoring</h3>
<p>Every move counts except help and a look at a station. Stay under par for 3 stars. A cheaper fix earns the Frugal badge, and resolving without <code>hint</code> earns Root cause.</p>
<h3>Tips</h3>
<p>Most incidents have more than one cause, so trace one request of each kind before you change anything. Turning every setting up rarely works: accuracy, speed and cost pull against each other. </p>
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
    for f in ("incidents.js", "engine.js", "stage.js", "play.css", "share.png"):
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
        + (f'<meta property="og:image" content="{site}/assets/play/share.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'
           f'<meta property="og:image:alt" content="AI On-Call: a support bot gives wrong answers and you repair it">\n<meta name="twitter:image" content="{site}/assets/play/share.png">\n' if site else "")
        + f'<meta name="twitter:card" content="{"summary_large_image" if site else "summary"}">\n<link rel="icon" href="{favicon}">\n{theme_boot}\n'
        f'<link rel="preload" href="../assets/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossorigin>\n'
        + "".join(f'<link rel="stylesheet" href="../assets/{c}?v={version}">\n' for c in ("theme.css", "design.css", "walk/walk.css", "play/play.css"))
        + (('<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script>\n") if url else "")
        + "</head>\n<body>\n")
    scripts = f'<script src="../assets/walk/iso.js?v={version}" data-scene3d="../assets/walk/scene3d.js?v={version}" defer></script>\n' + "".join(f'<script src="../assets/{s}?v={version}" defer></script>\n' for s in ("shared.js", "play/stage.js", "play/incidents.js", "play/engine.js", "account.js"))
    page = head + BODY.replace("__REPO__", html.escape(repo)).replace("__PARENT__", parent) + scripts + "</body></html>\n"
    (out / "play").mkdir(parents=True, exist_ok=True)
    (out / "play" / "index.html").write_text(page, encoding="utf-8")
    print(f"play: AI On-Call -> {out / 'play'}")
    return "play/"
