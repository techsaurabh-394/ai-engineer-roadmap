"""Step-by-step picture lessons ("walks") for every lesson page (standard library only).

A walk is a scene plus 7 to 11 steps. Each step shows one thing in the picture and explains it in two or three short
sentences. The steps are written into the page as real HTML (search engines and readers without JavaScript get all of
them); site/walk/walk.js shows them one at a time and moves the picture.

Hand-written walks live in walks_hand.py. Every other lesson gets one built from its own Markdown and animation
steps, always in the same order: the everyday picture, the idea, the build-up, what goes wrong, a check, the recap.
"""
import html
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
TAGS = {"start": "Picture this", "problem": "Why we need this", "idea": "What it is", "why": "Why we need this", "answer": "What to answer", "build": "How it works", "numbers": "With real numbers", "breaks": "What goes wrong", "check": "Check yourself", "recap": "Remember this"}

# what a step's label looks like in the picture: (words, kind, icon, colour)
LOOK = [
    (r"question|user|ask|customer|you\b|person|human|review(er)?|approve|people", "user", "", "teal"),
    (r"\b(llm|model|encoder|decoder|transformer|teacher|student|judge|ai|ml|deep|generate|generator|network|router|expert|experts|planner|embed|acoustic|vocoder|pretrain|sft|bootstrap)\b", "model", "", "violet"),
    (r"index|database|store|vector db|redis|cache|memory|short-term|long-term|record|registry|space|hash", "db", "", "blue"),
    (r"documents?|docs|chunks?|text|paragraph|sentences?|files?|pages?|contexts?|list|summary|summaries|notes?|template|prompt|dataset|data|paper|dockerfile|log\b|logs|rubric|parents?|children", "doc", "", "amber"),
    (r"queue|broker|exchange|batch|requests|tasks|stream", "queue", "", "teal"),
    (r"server|service|worker|api|host|container|cluster|gpu|serve|deploy|pod|kubernetes|app\b|runner", "server", "", "blue"),
    (r"guard|limit|budget|block|filter|validate|risk|threat|protect|stop|wall|mask", "gate", "", "teal"),
    (r"layers?|stack|blocks?|full|pyramid|top layer", "layers", "", "blue"),
    (r"search|retrieve|find|lookup|scan|query|discover|look|recall", "block", "search", "teal"), (r"sort|rank|rerank|order|top[- ]?k|top \d", "block", "sort", "rose"),
    (r"merge|fuse|combine|join|mix|sum|add|both", "block", "merge", "violet"), (r"cut|split|chunk|trim|prune|crop", "block", "cut", "amber"),
    (r"score|measure|metric|evaluate|loss|bm25|count|statistic|chart|monitor|number", "block", "chart", "blue"), (r"fail|error|wrong|false|miss|bad|crash|leak|overfit|underfit", "block", "cross", "rose"),
    (r"check|verify|test|pass|done|answer|result|output|final|reply|good", "block", "check", "teal"), (r"retry|repeat|loop|again|cycle|refine|improve|update|epoch", "block", "loop", "amber"),
    (r"tool|function|call|act|action|execute|run|code", "block", "tool", "amber"), (r"cost|price|token budget|cheap|save memory", "block", "coin", "amber"), (r"alert|notify|warn", "block", "bell", "rose"),
    (r"time|clock|schedule|latency|wait|fast|warm|later", "block", "clock", "blue"), (r"image|picture|vision|frames?|patch", "block", "image", "violet"), (r"audio|sound|speech|wave|spectrum|mel", "block", "wave", "teal"),
    (r"send|request|message|stream|publish", "block", "send", "teal"), (r"route|branch|choose|pick|decide|select|swap", "block", "branch", "violet"), (r"plan|steps|schema|define|settings|config|goal|state", "block", "list", "blue"),
    (r"key|secret|auth|token", "block", "key", "amber"), (r"link|connect|attach|cite|edges?|graph", "block", "link", "teal"), (r"think|thought|reason|reflect|observe|attend|attention|watch|read", "block", "eye", "violet"),
    (r"write|edit|draft|tune|train|learn|fix|rewrite|expand|summar", "block", "edit", "amber"), (r"start|begin|input|first", "block", "play", "teal"),
]
FALLBACK = [("block", "star", "blue"), ("block", "target", "teal"), ("block", "plus", "amber"), ("block", "list", "violet"), ("block", "target", "rose")]


def esc(s) -> str:
    return html.escape(str(s), quote=False)


def rich(s: str) -> str:
    """Tiny markup for step text: **bold** and `code`. Everything else is escaped."""
    s = esc(re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s))
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    return re.sub(r"(?<![\w*])\*([^*\n]+)\*(?![\w*])", r"<em>\1</em>", s)


def look(label: str, sub: str, i: int) -> tuple:
    for text in (label, sub):
        for rx, kind, icon, colour in LOOK:
            if re.search(r"\b(?:" + rx + r")\b", text, re.I):
                return kind, icon, colour
    return FALLBACK[i % len(FALLBACK)]


# Lessons whose steps are not one line: positions, paths, and what travels at each step.
GRAPH = {
    "hybrid-search-flow": ([(-300, 0), (-70, -130), (-70, 130), (170, 0), (390, 0)], [(0, 1), (0, 2), (1, 3), (2, 3), (3, 4)], {1: [(0, 1)], 2: [(0, 2)], 3: [(1, 3), (2, 3)], 4: [(3, 4)]}),
    "12-ensemble-retrieval": ([(-300, 0), (-70, -130), (-70, 130), (170, 0), (390, 0)], [(0, 1), (0, 2), (1, 3), (2, 3), (3, 4)], {1: [(0, 1)], 2: [(0, 2)], 3: [(1, 3), (2, 3)], 4: [(3, 4)]}),
    "04-redis": ([(-300, 0), (-50, 0), (200, -125), (200, 125), (-300, 190)], [(0, 1), (1, 2), (1, 3), (0, 4)], {1: [(0, 1)], 2: [(1, 2)], 3: [(1, 3)], 4: [(0, 4)]}),
    "08-step-back-prompting": ([(-300, 60), (-110, -130), (110, 60), (110, 60), (340, 60)], None, None),
}
GRAPH.pop("08-step-back-prompting")


def places(n: int, loop: bool) -> list:
    """Screen positions: two rows that read left to right, or a ring for loops."""
    if loop:
        return {3: [(-150, -90), (150, -90), (0, 110)], 4: [(-170, -110), (150, -110), (170, 110), (-150, 110)], 5: [(-210, -110), (0, -150), (210, -110), (120, 110), (-120, 110)], 6: [(-220, -110), (0, -150), (220, -110), (220, 100), (0, 140), (-220, 100)]}.get(n) or [(i * 200, 0) for i in range(n)]
    if n <= 3:
        return [((i - (n - 1) / 2) * 225, 24 * (-1) ** i) for i in range(n)]
    top = (n + 1) // 2
    pos = [((i - (top - 1) / 2) * 225, -115 + 18 * (i % 2)) for i in range(top)]
    low = n - top
    return pos + [((i - (low - 1) / 2) * 225 + (0 if low == top else 0), 118 + 18 * (i % 2)) for i in range(low)]


def sentences(text: str, limit: int) -> str:
    """The first sentences of a paragraph, up to a word limit. Never cuts a sentence."""
    parts, out, n = re.split(r"(?<=[.!?:])\s+(?=[A-Z\"“`*])", text.strip()), [], 0
    for p in parts:
        w = len(p.split())
        if out and n + w > limit:
            break
        out.append(p)
        n += w
    return re.sub(r":$", ".", " ".join(out))


def section(md: str, title: str) -> str:
    m = re.search(r"^## " + re.escape(title) + r"\s*\n(.*?)(?=^## |\Z)", md, re.M | re.S)
    return m.group(1).strip() if m else ""


def bullets(text: str) -> list:
    out = []
    for line in text.split("\n"):
        m = re.match(r"^\s{0,1}[-*]\s+(.+)$", line)
        if m:
            out.append(m.group(1).strip())
        elif out and re.match(r"^\s{2,}\S", line) and not re.match(r"^\s*[-*]\s", line):
            out[-1] += " " + line.strip()
    return out


def glossary() -> list:
    out = []
    for line in (ROOT / "docs" / "glossary.md").read_text(encoding="utf-8").split("\n"):
        m = re.match(r"^\|\s*\*\*(.+?)\*\*\s*(?:\(([^)]+)\))?[^|]*\|\s*(.+?)\s*\|", line)
        if m:
            name = re.sub(r"[*`]", "", m.group(1))
            out.append((name, m.group(3)))
    return out


GLOSSARY = glossary()


def words_in(text: str, used: set, own: str, n: int = 1) -> list:
    """Glossary words that appear in the text for the first time in this lesson."""
    found = []
    plain = re.sub(r"[*`]", "", text)
    for name, meaning in GLOSSARY:
        if name.lower() in used or name.lower() == own.lower() or len(name) < 3:
            continue
        m = re.search(r"\b" + re.escape(name) + r"(?:s|es)?\b", plain, re.I)
        if m:
            found.append((m.start(), name, meaning))
    found.sort()
    for _, name, _m in found[:n]:
        used.add(name.lower())
    return [(a, b) for _, a, b in found[:n]]


def own_words(md: str) -> list:
    """The lesson's own "Words to know" list."""
    m = re.search(r"^Words to know[^\n]*\n(.*?)(?=\n\s*\n(?![-*])|\Z)", section(md, "Explain it like I'm new"), re.M | re.S)
    out = []
    for b in bullets(m.group(1)) if m else []:
        x = re.match(r"^\*\*(.+?):?\*\*:?\s*(.+)$", b)
        if x:
            out.append((re.sub(r"[*`]", "", x.group(1)).rstrip(":"), x.group(2)[0].upper() + x.group(2)[1:]))
    return out


def plain_steps() -> dict:
    """walk_plain.txt: one plain-words explanation per animation step, keyed by animation name."""
    out, key = {}, None
    for line in (pathlib.Path(__file__).with_name("walk_plain.txt")).read_text(encoding="utf-8").split("\n"):
        if line.startswith("# "):
            key = line[2:].strip()
            out[key] = []
        elif line.strip():
            out[key].append(line.strip())
    return out


PLAIN = plain_steps()


def why_lines() -> dict:
    """walk_why.txt: what happens without this, and what gets better with it, one line per lesson."""
    out = {}
    for line in (pathlib.Path(__file__).with_name("walk_why.txt")).read_text(encoding="utf-8").split("\n"):
        if line.strip() and not line.startswith("#"):
            slug, without, with_it = [x.strip() for x in line.split(" | ")]
            out[slug] = (without, with_it)
    return out


WHY = why_lines()


def named(title: str, with_name: str, without: str) -> str:
    """A heading that names the topic, or a plain one when the title is a sentence of its own ("How Models See Images")."""
    if re.match(r"What (?:is|are) ", title):
        title = re.sub(r"^What (?:is|are) (?:an? )?|\?$", "", title)
    if re.match(r"(?:How|Why|What|When|Build|Deploy|Make|Inside|From|Learn)\b", title):
        return without
    return with_name.format(title)


def answer_step(faq: list, title: str, hot: list, all_on: bool = True) -> dict:
    """What to say when somebody asks, for example in an interview: the first question of the lesson's own list, answered."""
    if not faq:
        return {}
    q, a = faq[0]
    sc = dict(hot=hot, **({"all": 1} if all_on else {}))
    step = dict(tag="answer", s="What to answer", t=named(title, "{} in an interview", "If somebody asks you"), p=[f"In an interview or a meeting, the question is often: **{q}**"], key="", say=a, scene=sc)
    if len(faq) > 1:
        step["next_q"] = faq[1]
    return step


def auto(md: str, title: str, one: str, lesson: dict, slug: str = "", faq: list = ()) -> dict:
    steps_in, loop = lesson["steps"], lesson["kind"] == "loop"
    n, nodes, links, ids = len(steps_in), [], [], []
    bars = lesson["kind"] == "bars"
    if bars:
        f0 = lesson["frames"][0]
        mx = max(max(f["probs"]) for f in lesson["frames"]) or 1
        nodes = [dict(id="b", k="bars", x=0, y=60, c="blue", labels=lesson["labels"], vals=f0["probs"], max=round(mx, 4), gap=max(74, max(len(str(x)) for x in lesson["labels"]) * 9 + 14))]
        ids = ["b"]
    else:
        shape = GRAPH.get(lesson["name"])
        pos = shape[0] if shape else places(n, loop)
        for i, (label, sub, _c1, _c2) in enumerate(steps_in):
            kind, icon, colour = look(label, sub, i)
            nodes.append({k: v for k, v in dict(id=f"n{i}", k=kind, i=icon, c=colour, x=round(pos[i][0]), y=round(pos[i][1]), label=label, sub=sub, num=i + 1).items() if v != ""})
            ids.append(f"n{i}")
        pairs = [(i, i + 1) for i in range(n - 1)] + ([(n - 1, 0)] if loop and n > 2 else [])
        if shape:
            pairs = shape[1]
        for a, b in pairs:   # sideways paths swing around the objects, steep ones run straight
            dx, dy = pos[b][0] - pos[a][0], pos[b][1] - pos[a][1]
            bend = "line" if shape or abs(dy) > abs(dx) * 0.7 or abs(dy) > 120 else ("low" if loop and pos[a][1] > 0 else "")
            links.append([ids[a], ids[b], "", bend] if bend else [ids[a], ids[b]])
    used, steps, mine = set(), [], own_words(md)

    def new(text, k=1):
        """Up to k new words for this step: the lesson's own list first, then the glossary."""
        got = []
        for name, meaning in list(mine):
            if len(got) < k and re.search(r"\b" + re.escape(re.sub(r"\s*\(.*?\)", "", name)) + r"(?:s|es)?\b", re.sub(r"[*`]", "", text), re.I):
                got.append((name, meaning)); mine.remove((name, meaning)); used.add(name.lower())
        return got + words_in(text, used, title, k - len(got)) if len(got) < k else got

    said = PLAIN.get(lesson["name"], [])
    if said and len(said) != n:
        raise SystemExit(f"walk_plain.txt: {lesson['name']} has {len(said)} lines for {n} steps")
    eli = section(md, "Explain it like I'm new")
    paras = [re.sub(r"\s+", " ", p) for p in re.split(r"\n\s*\n", eli) if p.strip() and not re.match(r"^\s*([-*|`>#]|\d+\.)", p) and not re.match(r"^Words to know", p.strip())]
    first = sentences(paras[0], 62) if paras else sentences(one, 50)
    whole = dict(add=ids, ghost=1, hot=[])
    steps.append(dict(tag="start", s="Start here", t=named(title, "{} in everyday words", "First, an everyday picture"), p=[first], scene=dict(whole)))
    second = [sentences(paras[1], 30)] if len(paras) > 1 and not re.search(r"(?:^|\s)1\.\s", paras[1]) else []   # a list squeezed into one line reads badly
    word = new(one + " " + " ".join(second), 1)
    if len(one) + sum(map(len, second)) + sum(len(a) + len(b) + 12 for a, b in word) > 400:   # the panel has room for about 400 letters
        second = []
    steps.append(dict(tag="idea", s="The idea", t=named(title, "What {} means", "The idea in one sentence"), p=[one] + second, new=word, scene=dict(hot=[], ghost=1)))
    if slug not in WHY:
        raise SystemExit(f"walk_why.txt has no line for {slug}")
    steps.append(dict(tag="why", s="Why", t=named(title, "Why {} matters", "Why do we need it?"), p=[f"**Without it:** {WHY[slug][0]}", f"**With it:** {WHY[slug][1]}"], scene=dict(hot=[], ghost=1)))
    for i, (label, sub, c1, c2) in enumerate(steps_in):
        head = re.sub(r"^\d+\.\s*", "", c1).rstrip(".")
        sc = dict(hot=[ids[0]] if bars else [ids[i]])
        if bars:
            f = lesson["frames"][i]
            sc["set"] = {"b": dict(vals=[round(x, 4) for x in f["probs"]], keep=f["keep"])}
        else:
            if shape:
                sc["flow"] = [[ids[a], ids[b]] for a, b in shape[2].get(i, [])]
            elif i:
                sc["flow"] = [[ids[i - 1], ids[i]]]
        steps.append(dict(tag="build", s=label, t=head, p=[c2] + (extra := said[i:i + 1]), new=new(" ".join([head, c2] + extra)), scene=sc))
    if loop and not bars:
        steps[-1]["scene"]["flow"] = [[ids[i], ids[(i + 1) % n]] for i in range(n)]
        steps[-1]["scene"]["all"] = 1
    wrong = bullets(section(md, "Common mistakes"))
    if wrong:
        hot = ids[-1]
        if not bars:
            score = lambda i: len(set(re.findall(r"[a-z]{4,}", (steps_in[i][0] + " " + steps_in[i][1] + " " + steps_in[i][2]).lower())) & set(re.findall(r"[a-z]{4,}", wrong[0].lower())))
            hot = ids[max(range(n), key=lambda i: (score(i), i))]
        steps.append(dict(tag="breaks", s="Mistakes", t=named(title, "Common mistakes with {}", "Where people get it wrong"), p=[], ul=wrong[:3], scene=dict(hot=[hot], bad=[hot], note={hot: "watch out here"})))
    if n >= 4 and not bars:
        k = 1 if n < 5 else 2
        opts = [re.sub(r"^\d+\.\s*", "", s[2]).rstrip(".") for s in steps_in]
        right, order = k + 1, [k + 1, 0 if k > 0 else n - 1, n - 1 if k + 1 != n - 1 else k - 1]
        rot = len(title) % 3
        order = order[rot:] + order[:rot]
        steps.append(dict(tag="check", s="Quick check", t="What happens next?", p=[f"The picture is at this point: **{opts[k]}**. What comes straight after it?"],
                          quiz=[(opts[j], j == right, f"Right. Step {right + 1} follows step {k + 1}." if j == right else (f"Not yet. That is step {j + 1}. Go back and follow the ball once more." if j > k else f"That already happened: it is step {j + 1}.")) for j in order], scene=dict(hot=[ids[k]], note={ids[k]: "you are here"})))
    ans = answer_step(list(faq), title, ids)
    if ans:
        steps.append(ans)
    rec = bullets(section(md, "Recap"))
    if rec:
        steps.append(dict(tag="recap", s="Recap", t=named(title, "{}: what to remember", "Three things to remember"), p=[], ul=rec[:3], scene=dict(hot=ids, all=1, **({"flow": [[x[0], x[1]] for x in links]} if links else {}))))
    return dict(nodes=nodes, links=links, steps=steps)


def with_answer(w: dict, faq: list, title: str) -> dict:
    """Hand-written walks get the same "what to answer" step, just before the recap, with the recap's picture."""
    steps = list(w["steps"])
    ans = answer_step(list(faq), title, [])
    if ans and not any(s["tag"] == "answer" for s in steps):
        ans["scene"] = {k: v for k, v in steps[-1]["scene"].items() if k != "flow"}
        steps.insert(len(steps) - 1, ans)
    return dict(w, steps=steps)


def render(slug: str, w: dict, title: str, lab: str = "") -> str:
    """The walk as HTML. Text first, scene as JSON for walk.js."""
    steps, scene, items = w["steps"], dict(nodes=w["nodes"], links=w.get("links", []), steps=[]), []
    for i, s in enumerate(steps):
        sc = dict(s.get("scene", {}))
        scene["steps"].append(sc)
        body = "".join(f"<p>{rich(p)}</p>" for p in s.get("p", []))
        if s.get("ul"):
            body += "<ul>" + "".join(f"<li>{rich(x)}</li>" for x in s["ul"]) + "</ul>"
        if s.get("say"):
            body += f'<p class="w-key"><b>Say it like this</b> {rich(s["say"])}</p>'
            if s.get("next_q"):
                body += f'<details class="w-more"><summary>{rich(s["next_q"][0])}</summary><p>{rich(s["next_q"][1])}</p></details>'
        if s.get("key"):
            body += f'<p class="w-key"><b>Key idea</b> {rich(s["key"])}</p>'
        for name, meaning in s.get("new", []):
            body += f'<p class="w-new"><b>New word: {esc(name)}</b> {rich(meaning)}</p>'
        if s.get("quiz"):
            body += '<div class="w-quiz" role="group" aria-label="Choose an answer">' + "".join(f'<button type="button" data-ok="{1 if ok else 0}" data-say="{html.escape(say, quote=True)}">{rich(t)}</button>' for t, ok, say in s["quiz"]) + '</div><p class="w-say" aria-live="polite"></p>'
        items.append(f'<li class="w-step" data-tag="{s["tag"]}" data-s="{html.escape(s["s"], quote=True)}"><p class="w-tag">{TAGS[s["tag"]]}</p><h2>{rich(s["t"])}</h2>{body}</li>')
    meters = w.get("meters", [])
    if meters:
        scene["meters"] = [s.get("m", {}) for s in steps]
    chips = "".join(f'<li data-m="{i}"><span>{esc(m)}</span><b>–</b></li>' for i, m in enumerate(meters))
    data = json.dumps(scene, separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/")
    return (f'<section class="walk" data-walk="{html.escape(slug)}" aria-label="{html.escape(title, quote=True)}, step by step">'
            f'<div class="w-stage">{f"<ul class=w-meters>{chips}</ul>" if meters else ""}<div class="w-pic"></div></div>'
            f'<ol class="w-steps">{"".join(items)}</ol>{lab}'
            f'<script type="application/json">{data}</script></section>').replace("<ul class=w-meters>", '<ul class="w-meters">')
