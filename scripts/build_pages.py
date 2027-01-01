#!/usr/bin/env python3
"""Static, indexable article pages for every topic (standard library only).

Called at the end of scripts/build_site.py. The interactive viewer uses hash links (#rag-flow), which search
engines treat as one page. This step writes one plain HTML page per topic so each lesson can be found,
shared and cited on its own:

  _site/learn/index.html               every topic, grouped by phase
  _site/learn/<slug>/index.html        one article per topic Markdown file, with its animations
  _site/img/*.svg                      diagrams from assets/ that the articles use
  _site/sitemap.xml                    only when SITE_URL is set (sitemaps need absolute URLs);
                                       submit it in Google Search Console

Optional environment variables (all can be left unset; the site then builds exactly as before plus /learn/):
  SITE_URL            public address of the site, e.g. https://mernstackdev.com/ai-roadmap
                      adds canonical links, Open Graph URLs, JSON-LD and sitemap.xml
  PARENT_SITE_NAME    e.g. MernStackDev    } adds a link back to the main site in the header
  PARENT_SITE_URL     e.g. https://mernstackdev.com
  ADSENSE_CLIENT      e.g. ca-pub-1234567890123456: adds the AdSense script to article pages only,
                      never to the interactive lessons or the quiz
"""
import html
import json
import os
import pathlib
import re
import shutil
import datetime
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_guides  # noqa: E402
import build_hindi  # noqa: E402
import project_notes  # noqa: E402
import seo  # noqa: E402
import walk_build  # noqa: E402
from walks_hand import HAND  # noqa: E402
from search_titles import SEARCH_TITLES  # noqa: E402
PAGES_PREFIX = "https://techsaurabh-394.github.io/ai-engineer-roadmap/"


def env(name: str) -> str:
    return os.environ.get(name, "").strip().rstrip("/") if name in ("SITE_URL", "PARENT_SITE_URL") else os.environ.get(name, "").strip()


# ------------------------------------------------------------------ slugs and links
def slugify(text: str) -> str:
    text = re.sub(r"<[^>]+>", "", text).lower()
    text = re.sub(r"[^\w\s-]", "", text)
    return re.sub(r"[\s_]+", "-", text).strip("-")


def topic_slug(path: pathlib.Path, taken: set) -> str:
    base = re.sub(r"^\d+-", "", path.stem)
    slug = base if base not in taken else f"{base}-{path.parent.parent.name[:2]}"
    taken.add(slug)
    return slug


class Linker:
    """Rewrites links and images in topic Markdown so they work on the built site."""

    def __init__(self, repo: str, slugs: dict, out: pathlib.Path):
        self.repo, self.slugs, self.out = repo, slugs, out
        self.copied = set()

    def href(self, url: str, src: pathlib.Path) -> str:
        if url.startswith("#") or url.startswith("mailto:"):
            return url
        if url.startswith(PAGES_PREFIX):
            return "../../" + url[len(PAGES_PREFIX):]
        if re.match(r"^[a-z]+://", url):
            return url
        path, _, anchor = url.partition("#")
        target = (src.parent / path).resolve()
        try:
            rel = target.relative_to(ROOT).as_posix()
        except ValueError:
            return self.repo
        if rel in self.slugs:
            return f"../{self.slugs[rel]}/" + (f"#{anchor}" if anchor else "")
        kind = "tree" if target.is_dir() else "blob"
        return f"{self.repo}/{kind}/main/{rel}" + (f"#{anchor}" if anchor else "")

    def phase_url(self, pid: str) -> str:
        n = next((p["n"] for p in NAV["phases"] if p["id"] == pid), int(pid))
        return f"../learn/phase-{n}/"

    def img(self, url: str, src: pathlib.Path) -> str:
        if re.match(r"^[a-z]+://", url):
            return url
        target = (src.parent / url).resolve()
        try:
            rel = target.relative_to(ROOT).as_posix()
        except ValueError:
            return ""
        if rel.startswith("assets/anim/"):
            return "../../anim/" + target.name
        if rel.startswith("assets/") and target.exists():
            dst = self.out / "img" / target.name
            if target.name not in self.copied:
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(target, dst)
                self.copied.add(target.name)
            return "../../img/" + target.name
        return f"{self.repo}/raw/main/{rel}"


# ------------------------------------------------------------------ Markdown
def inline(text: str, link) -> str:
    """Inline Markdown -> HTML: code, links, bold, italics. Everything else is escaped."""
    stash = []

    def keep(fragment: str) -> str:
        stash.append(fragment)
        return f"\x00{len(stash) - 1}\x00"

    def fmt(t: str) -> str:
        # placeholders (\x00n\x00) pass through escaping and emphasis untouched
        t = html.escape(t, quote=False)
        t = re.sub(r"\*\*(?=\S)(.+?)(?<=\S)\*\*", r"<strong>\1</strong>", t)  # allows *italics* inside
        t = re.sub(r"(?<![\w*])\*([^*\n]+)\*(?![\w*])", r"<em>\1</em>", t)
        return re.sub(r"(?<![\w_])_([^_\n]+)_(?![\w_])", r"<em>\1</em>", t)

    text = re.sub(r"`([^`]+)`", lambda m: keep(f"<code>{html.escape(m.group(1))}</code>"), text)

    def a(m):
        label, url = m.group(1), m.group(2).strip()
        target = link(url)
        ext = ' rel="noopener"' if re.match(r"^[a-z]+://", target) and "mernstackdev.com" not in target else ""
        return keep(f'<a href="{html.escape(target, quote=True)}"{ext}>{fmt(label)}</a>')

    text = re.sub(r"(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)", a, text)
    # bare addresses in "Go deeper" lists become links, named by their site
    def bare(m):
        url = m.group(0).rstrip(".,;:)")
        host = re.sub(r"^https?://(www\.)?", "", url).split("/")[0]
        return keep(f'<a href="{html.escape(url, quote=True)}" rel="noopener">{html.escape(host)}</a>') + m.group(0)[len(url):]
    text = re.sub(r"https?://[^\s<>\x00]+", bare, text)
    text = fmt(text)
    while "\x00" in text:
        text = re.sub(r"\x00(\d+)\x00", lambda m: stash[int(m.group(1))], text)
    return text


def render(md: str, link, img) -> tuple:
    """Markdown -> (title, html, toc). Covers what the topic pages use: headings, paragraphs, lists,
    code fences, tables, block quotes and images."""
    lines = md.replace("\r\n", "\n").split("\n")
    out, toc, title = [], [], ""
    i, ids = 0, set()

    def heading_id(text):
        base = slugify(text) or "section"
        hid, n = base, 2
        while hid in ids:
            hid, n = f"{base}-{n}", n + 1
        ids.add(hid)
        return hid

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped or stripped.startswith("<!--"):
            i += 1
            continue
        fence = re.match(r"^(```+|~~~+)\s*([\w+-]*)", stripped)
        if fence:
            mark, lang, buf = fence.group(1), fence.group(2), []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith(mark):
                buf.append(lines[i])
                i += 1
            i += 1
            cls = f' class="language-{html.escape(lang)}"' if lang else ""
            out.append(f"<pre tabindex=\"0\"><code{cls}>{html.escape(chr(10).join(buf))}</code></pre>")
            continue
        h = re.match(r"^(#{1,4})\s+(.+?)\s*#*$", stripped)
        if h:
            level, text = len(h.group(1)), h.group(2)
            if level == 1 and not title:
                title = re.sub(r"[*`]", "", text)
            else:
                level = max(level, 2)
                hid = heading_id(text)
                if level == 2:
                    toc.append((hid, re.sub(r"<[^>]+>", "", inline(text, link))))
                out.append(f'<h{level} id="{hid}">{inline(text, link)}</h{level}>')
            i += 1
            continue
        if stripped.startswith("<details"):   # a question with a hidden answer
            buf = []
            while i < len(lines):
                buf.append(lines[i])
                i += 1
                if "</details>" in buf[-1]:
                    break
            blob = re.sub(r"</?details>", "", "\n".join(buf))
            summary = re.search(r"<summary>(.*?)</summary>", blob, re.S)
            inner = render(blob.replace(summary[0], "", 1) if summary else blob, link, img)[1]
            out.append(f'<details class="qa"><summary>{inline(summary[1].strip() if summary else "Answer", link)}</summary>{inner}</details>')
            continue
        if stripped.startswith(">"):
            buf = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                buf.append(lines[i].strip()[1:].strip())
                i += 1
            text = " ".join(b for b in buf if b)
            cls = ' class="meta"' if "**Level:**" in text else ""
            out.append(f"<blockquote{cls}><p>{inline(text, link)}</p></blockquote>")
            continue
        if stripped.startswith("|") and i + 1 < len(lines) and re.match(r"^\s*\|?\s*:?-{3,}", lines[i + 1]):
            def cells(row):
                return [c.strip() for c in row.strip().strip("|").split("|")]
            head = cells(lines[i])
            i += 2
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(cells(lines[i]))
                i += 1
            t = ["<div class=\"table-scroll\" tabindex=\"0\"><table><thead><tr>"]
            t += [f"<th>{inline(c, link)}</th>" if c.strip() else "<td></td>" for c in head]
            t.append("</tr></thead><tbody>")
            for r in rows:
                t.append("<tr>" + "".join(f"<td>{inline(c, link)}</td>" for c in r) + "</tr>")
            t.append("</tbody></table></div>")
            out.append("".join(t))
            continue
        image = re.match(r"^!\[([^\]]*)\]\(([^)\s]+)\)\s*$", stripped)
        if image:
            src = img(image.group(2))
            if src:
                alt = html.escape(image.group(1), quote=True)
                out.append(f'<figure><img src="{html.escape(src, quote=True)}" alt="{alt}" loading="lazy" decoding="async">'
                           f"<figcaption>{html.escape(image.group(1))}</figcaption></figure>")
            i += 1
            continue
        if re.match(r"^\s*([-*+]|\d+\.)\s+", line):
            out.append(render_list(lines, i, link))
            i = render_list.end
            continue
        buf = [stripped]
        i += 1
        while i < len(lines):
            nxt = lines[i].strip()
            if (not nxt or nxt.startswith(("#", ">", "```", "~~~", "|", "<!--", "<details")) or re.match(r"^([-*+]|\d+\.)\s+", nxt)
                    or re.match(r"^!\[", nxt)):
                break
            buf.append(nxt)
            i += 1
        out.append(f"<p>{inline(' '.join(buf), link)}</p>")
    # the same inside a numbered list, where the answer follows the question on one line
    page_html = re.sub(r"\s*&lt;details&gt;\s*&lt;summary&gt;(.*?)&lt;/summary&gt;(.*?)&lt;/details&gt;", r'<details class="qa"><summary>\1</summary><p>\2</p></details>', "\n".join(out), flags=re.S)
    return title, page_html, toc


def render_list(lines, start, link):
    """Ordered and unordered lists, nested by indentation. Sets render_list.end to the next line index."""
    def indent(s):
        return len(s) - len(s.lstrip(" "))

    def walk(i, base):
        ordered = bool(re.match(r"^\s*\d+\.\s", lines[i]))
        tag = "ol" if ordered else "ul"
        items = []
        while i < len(lines):
            line = lines[i]
            if not line.strip():
                nxt = next((l for l in lines[i + 1:] if l.strip()), "")
                if re.match(r"^\s*([-*+]|\d+\.)\s+", nxt) and indent(nxt) >= base:
                    i += 1
                    continue
                break
            ind = indent(line)
            m = re.match(r"^\s*([-*+]|\d+\.)\s+(.*)$", line)
            if m and ind == base:
                items.append([inline(m.group(2), link), ""])
                i += 1
            elif m and ind > base and items:
                sub, i = walk(i, ind)
                items[-1][1] += sub
            elif not m and ind > base and items:
                items[-1][0] += " " + inline(line.strip(), link)
                i += 1
            else:
                break
        body = "".join(f"<li>{text}{sub}</li>" for text, sub in items)
        return f"<{tag}>{body}</{tag}>", i

    html_out, end = walk(start, indent(lines[start]))
    render_list.end = end
    return html_out


# ------------------------------------------------------------------ page template
CSS = """
.article-top{display:flex;align-items:center;gap:var(--s4);padding:var(--s3) var(--s5);border-bottom:1px solid var(--line);background:var(--surface);flex-wrap:wrap}
.article-top a{color:var(--text-2);text-decoration:none;font-weight:600;font-size:var(--fs-sm)}
.article-top a:hover{color:var(--accent)}
.article-top .home{display:flex;align-items:center;gap:var(--s2);color:var(--text);font-size:var(--fs-md)}
.foot-guides{display:flex;flex-wrap:wrap;gap:6px 22px;margin-bottom:12px}.foot-guides a{font-weight:600}
.article-top .grow{flex:1}
.article{max-width:760px;margin:0 auto;padding:var(--s6) var(--s5) var(--s8);font-size:17px;line-height:1.7;color:var(--text)}
.crumbs{font-size:var(--fs-sm);color:var(--muted);margin-bottom:var(--s4)}
.crumbs a{color:var(--muted)}
.article h1{font-size:clamp(28px,4vw,var(--fs-3xl));line-height:1.15;margin:0 0 var(--s4)}
.article h2{font-size:var(--fs-xl);margin:var(--s7) 0 var(--s3);line-height:1.25}
.article h3{font-size:var(--fs-lg);margin:var(--s6) 0 var(--s2)}
.article a{color:var(--accent)}
.article p,.article ul,.article ol{margin:0 0 var(--s4)}
.article li{margin-bottom:var(--s2)}
.article blockquote{margin:0 0 var(--s5);padding:var(--s3) var(--s4);border-left:4px solid var(--accent);background:var(--accent-soft);border-radius:var(--r1)}
.article blockquote p{margin:0}
.article blockquote.meta{font-size:var(--fs-sm)}
.article code{font-family:var(--mono);font-size:.88em;background:var(--surface-2);padding:.1em .35em;border-radius:5px}
.article pre{background:var(--stage-bg);border:1px solid var(--line);border-radius:var(--r2);padding:var(--s4);overflow-x:auto;font-size:14px;line-height:1.55}
.article pre code{background:none;padding:0}
.article figure{margin:var(--s5) 0;padding:var(--s3);background:var(--stage-bg);border:1px solid var(--line);border-radius:var(--r2)}
.article figure img{display:block;width:100%;height:auto}
.article figcaption{font-size:var(--fs-sm);color:var(--muted);margin-top:var(--s2)}
.table-scroll{overflow-x:auto;margin:0 0 var(--s5);border:1px solid var(--line);border-radius:var(--r2)}
.article table{border-collapse:collapse;width:100%;font-size:15px}
.article th,.article td{padding:var(--s2) var(--s3);border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
.article th{background:var(--surface-2)}
.cta{display:flex;flex-wrap:wrap;gap:var(--s3);margin:var(--s5) 0}
.cta a{display:inline-flex;align-items:center;min-height:var(--tap);padding:0 var(--s4);border-radius:var(--r1);font-weight:600;text-decoration:none;border:1px solid var(--line-strong);color:var(--text)}
.cta a.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.toc{background:var(--surface);border:1px solid var(--line);border-radius:var(--r2);padding:var(--s3) var(--s4);margin:0 0 var(--s5)}
.toc summary{cursor:pointer;font-weight:600}
.toc ol{margin:var(--s2) 0 0}
.pager{display:grid;grid-template-columns:1fr 1fr;gap:var(--s3);margin-top:var(--s7)}
.pager a{display:block;padding:var(--s3) var(--s4);border:1px solid var(--line);border-radius:var(--r2);text-decoration:none;background:var(--surface);color:var(--text)}
.pager a span{display:block;font-size:var(--fs-xs);color:var(--muted)}
.pager .next{text-align:right}
.phase{margin:var(--s7) 0 var(--s3)}
.article-foot{max-width:760px;margin:0 auto;padding:var(--s5);color:var(--muted);font-size:var(--fs-sm);border-top:1px solid var(--line)}
.related{margin:var(--s6) 0}.related h2{font-size:var(--fs-lg)!important;margin:0 0 var(--s3)!important}
.answer-first{font-size:1.08em;font-weight:500;border-left:4px solid var(--accent);padding:var(--s2) var(--s4);background:var(--accent-soft);border-radius:var(--r1);margin:0 0 var(--s5)}
.meta-line{color:var(--muted);font-size:var(--fs-sm);margin:0 0 var(--s4)}
.glossary dt{font-weight:700;margin-top:var(--s4);scroll-margin-top:72px}.glossary dd{margin:2px 0 0;color:var(--text)}.glossary dt:target{background:var(--accent-soft);border-radius:var(--r1)}
.lesson-list{list-style:none;padding:0}
.lesson-list li{padding:var(--s3) 0;border-bottom:1px solid var(--line);margin:0}
.lesson-list a{font-weight:600;text-decoration:none}
.lesson-list p{margin:var(--s1) 0 0;color:var(--text-2);font-size:15px}
.lesson-list small{color:var(--muted)}
@media (max-width:560px){.pager{grid-template-columns:1fr}.pager .next{text-align:left}}
"""

PAGE = """<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="color-scheme" content="light dark">
{canonical}
<meta property="og:type" content="{og_type}">
<meta property="og:title" content="{og_title}">
<meta property="og:description" content="{desc}">
{og_url}{extra_head}<link rel="icon" href="{favicon}">
{theme_boot}
<link rel="stylesheet" href="{root}assets/theme.css?v={version}">
<style>{css}</style>
<link rel="preload" href="{root}assets/fonts/bricolage-grotesque.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{root}assets/design.css?v={version}">{walk_css}
{jsonld}{ads}</head><body{body_cls}>
<a class="skip" href="#main">Skip to the content</a>
<header class="topbar">
<button id="menu" class="icon-btn menu-btn" type="button" aria-label="Open the list of lessons" aria-expanded="false" aria-controls="sidebar">{ic_menu}<span class="menu-label">All lessons</span></button>
<a class="brand" href="{root}"><span class="logo" aria-hidden="true">AI</span><span><span class="name-long">AI Engineer </span>Roadmap</span></a>
<nav class="topnav" aria-label="Sections"><a href="{root}">Lessons</a><a href="{root}#topics">Topics</a><a href="{root}#roadmap">Roadmap</a><a href="{root}play/">Play</a><a href="{root}quiz/">Quiz</a><a href="{root}learn/"{cur_learn}>Articles</a></nav>{parent}
<span class="grow"></span>
<div class="searchbox">{ic_search}<input id="q" type="search" placeholder="Search {n_topics} topics" aria-label="Search topics" autocomplete="off"><kbd aria-hidden="true">/</kbd></div>
<a class="icon-btn acct-btn" href="{root}dashboard/" data-acct><span class="acct-ava" aria-hidden="true"></span><span class="acct-label">Log in</span></a>
<button id="theme" class="icon-btn" type="button" aria-label="Change theme"></button>
<a class="icon-btn" href="{repo}" rel="noopener"><span class="name-long">GitHub</span><span class="sr-only">repository</span></a>
</header>
<div class="layout">
<aside class="sidebar" id="sidebar" aria-label="All topics">
<div class="mobile-search"><input id="q2" type="search" placeholder="Search {n_topics} topics" aria-label="Search topics" autocomplete="off"></div>
{sidebar}
</aside>
<div class="page-col">
<main id="main" class="article{main_cls}" data-slug="{slug}" data-lessons="{lessons}">
{body}
</main>
<footer class="article-foot">{foot}</footer>
</div>
</div>
<div class="scrim" hidden></div>
<script src="{root}assets/shared.js?v={version}" defer></script>
<script src="{root}assets/chrome.js?v={version}" defer></script>
<script src="{root}assets/account.js?v={version}" defer></script>{walk_js}
</body></html>
"""


def jsonld(obj) -> str:
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace("</", "<\\/") + "</script>\n"


def page(**kw) -> str:
    site, parent_name, parent_url, ads = env("SITE_URL"), env("PARENT_SITE_NAME"), env("PARENT_SITE_URL"), env("ADSENSE_CLIENT")
    url = f"{site}/{kw['path']}" if site else ""
    kw.setdefault("og_type", "article")
    kw.setdefault("extra_head", "")
    return PAGE.format(
        lang=kw.get("lang", "en"),
        title=html.escape(kw["title"]), desc=html.escape(kw["desc"], quote=True), og_title=html.escape(kw["og_title"], quote=True),
        og_type=kw["og_type"],
        canonical=f'<link rel="canonical" href="{url}">' if url else "",
        og_url=f'<meta property="og:url" content="{url}">\n' if url else "",
        extra_head=kw["extra_head"],
        favicon=kw["favicon"], theme_boot=kw["theme_boot"], root=kw["root"], version=kw["version"], css=CSS,
        jsonld="".join(jsonld(j) for j in kw.get("ld", [])) if site else "",
        ads=(f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={html.escape(ads)}" '
             'crossorigin="anonymous"></script>\n') if ads and kw.get("allow_ads") else "",
        parent=f'<a class="parent-pill" href="{html.escape(parent_url)}">← {html.escape(parent_name or "Main site")}</a>' if parent_url else "",
        repo=kw["repo"], body=kw["body"], foot=kw.get("foot", ""),
        ic_menu=ICON_MENU, ic_search=ICON_SEARCH, n_topics=NAV["count"], cur_learn=' aria-current="page"' if kw["path"] == "learn/" else "",
        sidebar=sidebar_html(kw["root"], kw.get("slug", ""), kw.get("phase", "")), slug=html.escape(kw.get("slug", "")),
        lessons=html.escape(",".join(kw.get("lessons", []))),
        body_cls=' class="drawer readpage"' if kw.get("walk") else ' class="drawer"',
        main_cls=" has-walk" if kw.get("walk") else "",
        walk_css=f'\n<link rel="stylesheet" href="{kw["root"]}assets/walk/walk.css?v={kw["version"]}">' if kw.get("walk") else "",
        walk_js="".join(f'\n<script src="{kw["root"]}assets/walk/{f}?v={kw["version"]}" defer{" data-scene3d=" + chr(34) + kw["root"] + "assets/walk/scene3d.js?v=" + kw["version"] + chr(34) if f == "walk.js" else ""}></script>' for f in ("iso.js", "walk.js"))
                + "".join(f'\n<script src="{kw["root"]}assets/{f}?v={kw["version"]}" defer></script>' for f in ("core/quizshared.js", "lessonquiz.js")) if kw.get("walk") else "",
    )


# ------------------------------------------------------------------ sidebar shared by every article page
ICON_MENU = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'
ICON_SEARCH = '<svg class="ic sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>'
ICON_CHEVRON = '<svg class="ic sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
NAV = {"phases": [], "by_phase": {}, "count": 0}


def sidebar_html(root: str, current_slug: str = "", current_phase: str = "") -> str:
    """Every topic, grouped by phase, in the same markup as the interactive page's sidebar (chrome.js adds ticks and search)."""
    out = ['<div id="nav">']
    for p in NAV["phases"]:
        items = NAV["by_phase"].get(p["id"], [])
        if not items:
            continue
        here = current_phase == p["id"] or any(a["slug"] == current_slug for a in items)
        lis = []
        for a in items:
            cur = ' aria-current="page"' if a["slug"] == current_slug else ""
            names = html.escape(",".join(l["name"] for l in a["lessons"]))
            lis.append(f'<li><a href="{root}learn/{a["slug"]}/" data-slug="{a["slug"]}" data-lessons="{names}"{cur}>'
                       f'<span class="t">{html.escape(a["title"])}</span><span class="m">{a["min"]} min</span></a></li>')
        out.append(f'<div class="nav-phase" data-phase="{p["id"]}"><button type="button" aria-expanded="{"true" if here else "false"}" aria-controls="snav-{p["id"]}">'
                   f'<span class="phase-dot"></span><span class="t">Phase {p["n"]}: {html.escape(p["name"])}</span><span class="n" data-total="{len(items)}">{len(items)}</span>'
                   f'{ICON_CHEVRON}</button><ul class="nav-list" id="snav-{p["id"]}"{"" if here else " hidden"}>{"".join(lis)}</ul></div>')
    out.append("</div>")
    return "".join(out)


WHY = walk_build.why_lines()


def glossary_terms() -> list:
    """(name, pattern, meaning) from docs/glossary.md."""
    out = []
    for m in re.finditer(r"^\| \*\*(.+?)\*\*(.*?) \| (.+?) \|", (ROOT / "docs" / "glossary.md").read_text(encoding="utf-8"), re.M):
        names = [m[1]] + re.findall(r"\(([^)]+)\)", m[2])
        out.append((m[1], re.compile(r"(?<![\w-])(?:" + "|".join(re.escape(n) + "s?" for n in names) + r")(?![\w-])", 0 if m[1].isupper() else re.I), seo.plain(m[3])))
    return out


TERMS = glossary_terms()


def words_to_know(a) -> str:
    """Up to five glossary words that this lesson uses most, closed by default."""
    text = re.sub(r"<[^>]+>", " ", re.sub(r"<pre.*?</pre>", " ", a["body"], flags=re.S))
    hits = []
    for name, rx, meaning in TERMS:
        if rx.search(a["title"]):
            continue
        n = len(rx.findall(text))
        if n > 1:
            hits.append((n, name, meaning))
    hits = sorted(hits, key=lambda h: -h[0])[:5]
    if len(hits) < 2:
        return ""
    return ('<details class="toc words"><summary>Words to know</summary><dl>' + "".join(f"<dt>{html.escape(n)}</dt><dd>{html.escape(m)}</dd>" for _, n, m in hits)
            + '</dl><p><a href="../../glossary/">All words</a></p></details>')


def home_more() -> str:
    """The lower part of the front page, in the HTML itself: the guides, every lesson by phase, and first questions."""
    cols = []
    for p in NAV["phases"]:
        items = NAV["by_phase"].get(p["id"], [])
        if items:
            cols.append(f'<section><h3><a href="learn/phase-{p["n"]}/">Phase {p["n"]}: {html.escape(p["name"])}</a></h3><ul>'
                        + "".join(f'<li><a href="learn/{a["slug"]}/">{html.escape(a["title"])}</a></li>' for a in items) + "</ul></section>")
    every = [a for v in NAV["by_phase"].values() for a in v]
    hours = round(sum(a["min"] for a in every) / 60)
    faq = [("What is an AI engineer?", 'Someone who builds software around a ready-made AI model: a chat over company documents, or an agent that files tickets. <a href="what-is-ai-engineering/">Read what AI engineering is</a>.'),
           ("Can I start with no experience?", "Yes, to read and understand. Every lesson starts with an everyday picture and explains new words. To build things you also need basic Python."),
           ("How long does it take?", f'All {len(every)} lessons take about {hours} hours to read. With an hour a day, including practice, plan two to three months. <a href="how-to-become-an-ai-engineer/">Some of the day-by-day plans</a> take only one or two weeks.'),
           ("In which order should I learn?", "Follow the phases: first search and RAG, then how language models work, then agents, frameworks and MCP, then production. Phase 0 is an optional warm-up."),
           ("Is it free?", "Yes. All lessons, labs, quizzes and the game are free and open source. You need an account only if you want to save your progress on more than one device.")]
    return ('<div id="home-static"><section class="hs-guides"><h2>Plan your way</h2><div>'
            + "".join(f'<a href="{g["slug"]}/">{html.escape(g["nav"])}</a>' for g in build_guides.GUIDES) + '<a href="hi/" hreflang="hi" lang="hi">AI हिंदी में सीखें</a></div></section>'
            f'<section><h2>All {len(every)} lessons</h2><div class="hs-all">{"".join(cols)}</div></section>'
            '<section class="hs-faq"><h2>Questions before you start</h2>' + "".join(f"<h3>{q}</h3><p>{a}</p>" for q, a in faq) + "</section></div>")


# ------------------------------------------------------------------ build
def phase_label(pid: str, phases: dict) -> dict:
    p = phases.get(pid, {"name": f"Phase {int(pid)}", "n": int(pid)})
    return {"n": p["n"], "name": p["name"], "hub": f"learn/phase-{p['n']}/"}


def write(out: pathlib.Path, data: dict, version: str, favicon: str, theme_boot: str) -> int:
    repo, site = data["repo"], env("SITE_URL")
    parent_name, parent_url = env("PARENT_SITE_NAME"), env("PARENT_SITE_URL")
    phases = {p["id"]: p for p in data["phases"]}
    files = sorted(ROOT.glob("[01][0-9]-*/topics/*.md"))
    taken, slugs = set(), {}
    for f in files:
        slugs[f.relative_to(ROOT).as_posix()] = topic_slug(f, taken)

    anims_for = {}
    for lesson in data["lessons"]:
        for t in lesson["topics"]:
            anims_for.setdefault(t["path"], []).append(lesson)
    info = {t["path"]: t for lesson in data["lessons"] for t in lesson["topics"]}

    linker = Linker(repo, slugs, out)
    learn = out / "learn"
    if learn.exists():
        shutil.rmtree(learn)
    (out / "img").mkdir(exist_ok=True)
    shutil.copyfile(ROOT / "docs" / "social-preview.png", out / seo.OG_IMAGE)
    articles = []
    for f in files:
        rel = f.relative_to(ROOT).as_posix()
        md = f.read_text(encoding="utf-8")
        title, body, toc = render(md, lambda u, f=f: linker.href(u, f), lambda u, f=f: linker.img(u, f))
        pid = f.parent.parent.name[:2]
        one = info.get(rel, {}).get("plain") or re.sub(r"[*`]", "", (re.search(r"^\*\*In one line:\*\*\s*(.+)$", md, re.M) or [None, title])[1])
        level = info.get(rel, {}).get("level", "")
        minutes = info.get(rel, {}).get("min", 0)
        pub, mod = seo.file_dates(rel)
        mod = max(mod, seo.LESSONS_REWRITTEN)
        articles.append(dict(rel=rel, slug=slugs[rel], title=title or slugs[rel], body=body, toc=toc, phase=pid,
                             one=one.strip(), level=level, min=minutes, lessons=anims_for.get(rel, []),
                             faq=seo.faq_pairs(md), words=len(seo.plain(md).split()), pub=pub, mod=mod))

    by_phase = {}
    NAV.update(phases=sorted(data["phases"], key=lambda p: p["n"]), by_phase=by_phase, count=len(articles))
    for a in articles:
        by_phase.setdefault(a["phase"], []).append(a)
    by_slug = {a["slug"]: a for a in articles}
    lessons_total = len(data["lessons"])
    labs_total = len(data["labs"]["meta"])
    summary = (f"A free, open-source, interactive course on AI engineering: {len(articles)} lessons with animations, {labs_total} hands-on labs, "
               "runnable Python demos and quiz cards covering ML basics, RAG, LLM internals, agents, MCP, production AI, fine-tuning and multimodal AI.")
    common = dict(favicon=favicon, theme_boot=theme_boot, version=version, repo=repo)

    def related(a, items, n):
        """Up to 4 links: the lessons the page already points at, then neighbours in the phase."""
        picked, seen = [], {a["slug"]}
        for m in re.finditer(r'href="\.\./([a-z0-9-]+)/', a["body"]):
            x = by_slug.get(m.group(1))
            if x and x["slug"] not in seen and len(picked) < 4:
                seen.add(x["slug"]); picked.append(x)
        for k in (n + 1, n - 1, n + 2, n - 2):
            if 0 <= k < len(items) and items[k]["slug"] not in seen and len(picked) < 4:
                seen.add(items[k]["slug"]); picked.append(items[k])
        if not picked:
            return ""
        return ('<aside class="related" aria-label="Related lessons"><h2>Related lessons</h2><ul class="lesson-list">'
                + "".join(f'<li><a href="../{x["slug"]}/">{html.escape(x["title"])}</a><p>{html.escape(seo.trim(x["one"], 140))}</p></li>' for x in picked)
                + "</ul></aside>")

    foot_text = (f'<p>{html.escape(seo.SITE_NAME)} is free and open source (MIT) by <a href="{seo.AUTHOR["url"]}" rel="noopener">{seo.AUTHOR["name"]}</a>. '
            f'<a href="{repo}/issues" rel="noopener">Report a mistake</a> · <a href="{repo}" rel="noopener">Source on GitHub</a>.</p>')
    foot_for = lambda root: f'<nav class="foot-guides" aria-label="Guides">{build_guides.links(root)}<a href="{root}hi/" hreflang="hi" lang="hi">AI हिंदी में</a></nav>{foot_text}'  # noqa: E731

    walks = {}
    for pid, items in by_phase.items():
        phase = phase_label(pid, phases)
        for n, a in enumerate(items):
            md_text = (ROOT / a["rel"]).read_text(encoding="utf-8")
            hand = HAND.get(a["slug"])
            walk = walk_build.with_answer(hand, a["faq"], a["title"]) if hand else walk_build.auto(md_text, a["title"], seo.plain(a["one"]), a["lessons"][0], a["slug"], a["faq"])
            walk_html = walk_build.render(a["slug"], walk, a["title"])
            walks[a["slug"]] = walk
            labs_here = [(k, m) for k, m in data["labs"]["meta"].items() if any(l["name"] in m["lessons"] for l in a["lessons"])]
            cta = f'<a class="primary" href="#steps" data-open-walk>See it in {len(walk["steps"])} steps</a>'
            cta += "".join(f'<a href="../../#lab/{k}">Open the {html.escape(m["title"])}</a>' for k, m in labs_here)
            if a["slug"] in build_hindi.LESSONS:
                cta += f'<a href="../../hi/{a["slug"]}/" hreflang="hi" lang="hi">हिंदी में पढ़ें</a>'
            cta += f'<a href="{repo}/blob/main/{a["rel"]}" rel="noopener">Read on GitHub</a>'
            toc = ""
            if len(a["toc"]) >= 4:
                toc = ('<details class="toc"><summary>On this page</summary><ol>'
                       + "".join(f'<li><a href="#{hid}">{"In one picture" if hid == "watch-it" else text}</a></li>' for hid, text in a["toc"]) + "</ol></details>")
            if a["slug"] in project_notes.NOTES_BY_LESSON and toc:
                toc = toc.replace('<li><a href="#common-mistakes">', '<li><a href="#real-project">From a real project</a></li><li><a href="#common-mistakes">', 1)
            words = words_to_know(a)
            prev_a, next_a = (items[n - 1] if n else None), (items[n + 1] if n + 1 < len(items) else None)
            pager = '<nav class="pager" aria-label="More lessons in this phase">'
            pager += (f'<a href="../{prev_a["slug"]}/"><span>Previous</span>{html.escape(prev_a["title"])}</a>' if prev_a else "<span></span>")
            pager += (f'<a class="next" href="../{next_a["slug"]}/"><span>Next</span>{html.escape(next_a["title"])}</a>' if next_a else "<span></span>")
            pager += "</nav>"
            crumbs = (f'<nav class="crumbs" aria-label="Breadcrumb"><a href="../../">{seo.SITE_NAME}</a> / '
                      f'<a href="../phase-{phase["n"]}/">Phase {phase["n"]}: {html.escape(phase["name"])}</a></nav>')
            meta_line = (f'<p class="meta-line">{html.escape(a["level"] or "Lesson")} · {a["min"]} min read · '
                         f'Updated <time datetime="{a["mod"]}">{a["mod"]}</time> · By <a href="{seo.AUTHOR["sameAs"][1]}" rel="noopener author">{seo.AUTHOR["name"]}</a></p>') if a["min"] else ""
            answer = f'<p class="answer-first"><strong>In short:</strong> {html.escape(seo.plain(a["one"]))}</p>' if a["one"] else ""
            shot = ROOT / "docs" / "infographics" / f"{a['slug']}.jpg"
            figure, stages = "", [s["s"] for s in walk["steps"] if s["tag"] == "build"]
            if shot.exists():
                (out / "learn" / a["slug"]).mkdir(parents=True, exist_ok=True)
                shutil.copyfile(shot, out / "learn" / a["slug"] / f"{a['slug']}-infographic.jpg")
                alt = f"{a['title']} infographic. The steps: {'; '.join(stages)}." if stages else f"{a['title']} infographic."
                figure = (f'<figure class="info"><img src="{a["slug"]}-infographic.jpg" width="1200" height="630" loading="lazy" decoding="async" alt="{html.escape(alt, quote=True)}">'
                          f'<figcaption>{html.escape(a["title"])} in one picture. You may use it with a link to this page.</figcaption></figure>')
            names, quiz_html = {l["name"] for l in a["lessons"]}, ""
            asks = [q for q in data.get("quiz", []) if names & set(q["anims"])]
            if asks:
                quiz_html = ('<section class="lq" id="lesson-quiz"><h2 id="test-yourself">Test yourself</h2>'
                             + "".join(f'<details data-q="{html.escape(q["id"], quote=True)}"><summary>{html.escape(q["q"])}</summary><div>{q["a"]}</div></details>' for q in asks[:3])
                             + f'<p role="status"></p><p><a href="../../quiz/#lesson={html.escape(a["lessons"][0]["name"])}">'
                             + (f"All {len(asks)} questions of this lesson in the quiz" if len(asks) > 3 else "Open the full quiz") + "</a></p></section>")
            body_html = a["body"]
            if answer:   # the 'In short' box already says this; drop the identical 'In one line' paragraph that follows
                body_html = re.sub(r"<p><strong>In one line:</strong>.*?</p>", "", body_html, count=1, flags=re.S)
            # where the looping animation was: why we need it, and the infographic
            why = WHY.get(a["slug"])
            extra = (f'<h2 id="why">Why do we need it?</h2><dl class="why"><div><dt>Without it</dt><dd>{walk_build.rich(why[0])}</dd></div><div><dt>With it</dt><dd>{walk_build.rich(why[1])}</dd></div></dl>' if why else "")
            extra += f'<h2 id="watch-it">In one picture</h2>{figure}' if figure else ""
            body_html, hit = re.subn(r'<h2 id="watch-it">.*?(?=<h2 |\Z)', lambda m: extra, body_html, count=1, flags=re.S)
            if not hit:
                body_html = re.sub(r'(?=<h2 id="how-it-works")', lambda m: extra, body_html, count=1)
            note = project_notes.NOTES_BY_LESSON.get(a["slug"])
            if note:
                name, paras, refs = note
                box = (f'<section class="proj"><h2 id="real-project">From a real project</h2><p class="proj-name"><a href="https://github.com/techsaurabh-394/{name}" rel="noopener">{name}</a>, open source, by {seo.AUTHOR["name"]}</p>'
                       + "".join(f"<p>{walk_build.rich(x)}</p>" for x in paras)
                       + "<ul>" + "".join(f'<li><a href="{html.escape(u, quote=True)}" rel="noopener">{html.escape(t)}</a></li>' for t, u in refs) + "</ul></section>")
                body_html, hit = re.subn(r'(?=<h2 id="common-mistakes")', lambda m: box, body_html, count=1)
                if not hit:
                    raise SystemExit(f"no place for the project box in {a['slug']}")
            body = (f'<div class="lead">{crumbs}<h1>{html.escape(a["title"])}</h1>{meta_line}{answer}<div class="cta">{cta}</div>{toc}{words}</div>'
                    f'<aside class="side3d" id="steps" aria-label="The lesson as a 3D picture">{walk_html}</aside>'
                    f'<div class="full" id="full">{body_html}{quiz_html}{related(a, items, n)}{pager}</div>')
            path = f"learn/{a['slug']}/"
            title_t = SEARCH_TITLES.get(a["slug"]) or seo.page_title(a["title"])
            desc = seo.snippet(a["one"], "With a step-by-step picture, code and interview questions.")
            img = f"learn/{a['slug']}/{a['slug']}-infographic.jpg" if shot.exists() else None
            ld = seo.article_ld(site, path, a, phase, repo, parent_name, parent_url, a["words"], a["faq"], a["pub"], a["mod"], img) if site else []
            target = out / path
            target.mkdir(parents=True, exist_ok=True)
            (target / "index.html").write_text(page(
                title=title_t, og_title=title_t, desc=desc, path=path, root="../../", body=body, ld=ld, allow_ads=True, foot=foot_for("../../"), walk=True,
                slug=a["slug"], lessons=[l["name"] for l in a["lessons"]],
                extra_head=seo.head_meta(site, path, title_t, desc, "article", a["pub"], a["mod"], f"Phase {phase['n']}: {phase['name']}", img, f"{a['title']} infographic") + (build_hindi.alternates(site, a["slug"]) if a["slug"] in build_hindi.LESSONS else ""), **common),
                encoding="utf-8")

    # ---- one hub page per phase: a crawlable list with a short intro, linked from the index and from every lesson
    road = data.get("roadmap", {}).get("phases", {})
    for pid, items in by_phase.items():
        phase = phase_label(pid, phases)
        info_p = road.get(pid, {})
        mins = sum(x["min"] for x in items)
        blurb = info_p.get("why") or f"{len(items)} lessons on {phase['name']}."
        rows = "".join(f'<li><a href="../{x["slug"]}/">{html.escape(x["title"])}</a> <small>{html.escape(x["level"])} · {x["min"]} min</small>'
                       f'<p>{html.escape(seo.trim(x["one"], 220))}</p></li>' for x in items)
        outcomes = "".join(f"<li>{html.escape(o)}</li>" for o in info_p.get("outcomes", []))
        bits = [f'<nav class="crumbs" aria-label="Breadcrumb"><a href="../../">{seo.SITE_NAME}</a> / <a href="../">All lessons</a></nav>',
                f'<h1>Phase {phase["n"]}: {html.escape(phase["name"])}</h1>',
                f'<p class="meta-line">{len(items)} lessons · about {mins} minutes of reading</p>']
        if info_p.get("tagline"):
            bits.append(f'<p class="answer-first"><strong>{html.escape(info_p["tagline"])}.</strong> {html.escape(blurb)}</p>')
        if outcomes:
            bits.append(f"<h2>After this phase you can</h2><ul>{outcomes}</ul>")
        if info_p.get("needs"):
            bits.append(f'<p><strong>Before you start:</strong> {html.escape(info_p["needs"])}</p>')
        bits.append(f'<h2>Lessons in this phase</h2><ul class="lesson-list">{rows}</ul>')
        bits.append(f'<div class="cta"><a class="primary" href="../../#{items[0]["lessons"][0]["name"] if items[0]["lessons"] else ""}">Start with the interactive lesson</a>'
                    f'<a href="../../quiz/">Take the quiz</a></div>')
        path = phase["hub"]
        d = seo.snippet(f"{info_p.get('tagline', phase['name'])}. {blurb}", f"{len(items)} free lessons with step-by-step pictures and code.", 158)
        ttl = seo.page_title(f"Phase {phase['n']}: {phase['name']} lessons")
        (out / path).mkdir(parents=True, exist_ok=True)
        (out / path / "index.html").write_text(page(
            title=ttl, og_title=f"Phase {phase['n']}: {phase['name']}", desc=d, path=path, root="../../", body="".join(bits), phase=pid,
            ld=seo.hub_ld(site, path, phase, items, repo, parent_name, parent_url, d) if site else [], allow_ads=True, og_type="website", foot=foot_for("../../"),
            extra_head=seo.head_meta(site, path, f"Phase {phase['n']}: {phase['name']}", d, "website"), **common), encoding="utf-8")

    # ---- glossary: every term as a DefinedTerm (good for 'what is X' questions)
    gloss_md = (ROOT / "docs" / "glossary.md").read_text(encoding="utf-8") if (ROOT / "docs" / "glossary.md").exists() else ""
    terms = seo.glossary_terms(gloss_md)
    gloss_path = None
    if terms:
        gloss_path = "glossary/"
        rows = "".join(f'<dt id="{slugify(t)}">{html.escape(t)}</dt><dd>{html.escape(d)}</dd>' for t, d in terms)
        d = f"{len(terms)} AI engineering terms in plain English: token, embedding, RAG, agent, MCP, LoRA, attention and more."
        (out / "glossary").mkdir(exist_ok=True)
        (out / "glossary" / "index.html").write_text(page(
            title=seo.page_title("AI Engineering Glossary: plain-English definitions"), og_title="AI engineering glossary", desc=d, path=gloss_path,
            root="../", body=('<nav class="crumbs" aria-label="Breadcrumb"><a href="../">' + seo.SITE_NAME + '</a></nav><h1>AI engineering glossary</h1>'
                              f'<p class="answer-first">{html.escape(d)}</p><dl class="glossary">{rows}</dl>'),
            ld=seo.glossary_ld(site, gloss_path, terms, repo, parent_name, parent_url) if site else [], allow_ads=True, og_type="website", foot=foot_for("../"),
            extra_head=seo.head_meta(site, gloss_path, "AI engineering glossary", d, "website"), **common), encoding="utf-8")

    # ---- the index of all lessons
    sections = []
    for pid in sorted(by_phase):
        phase = phase_label(pid, phases)
        rows = []
        for a in by_phase[pid]:
            meta = f' <small>{html.escape(a["level"])} · {a["min"]} min</small>' if a["min"] else ""
            rows.append(f'<li><a href="{a["slug"]}/">{html.escape(a["title"])}</a>{meta}<p>{html.escape(a["one"])}</p></li>')
        sections.append(f'<h2 class="phase" id="phase-{pid}"><a href="phase-{phase["n"]}/">Phase {phase["n"]}: {html.escape(phase["name"])}</a></h2>'
                        f'<ul class="lesson-list">{"".join(rows)}</ul>')
    intro = (f"<h1>All {len(articles)} AI engineering lessons</h1>"
             "<p>Every lesson in the AI Engineer Roadmap as a readable article: machine-learning basics, RAG, embeddings, LLM internals, agents, "
             "MCP, production AI, fine-tuning and multimodal AI, from beginner to advanced. Each one has a 3D picture beside the text that you can step through.</p>"
             '<div class="cta"><a class="primary" href="../">Open the interactive roadmap</a><a href="../quiz/">Test yourself with the quiz</a>'
             + ('<a href="../glossary/">Glossary</a>' if terms else "") + "</div>")
    ld_index = ([{"@context": "https://schema.org", "@type": "CollectionPage", "@id": f"{site}/learn/", "url": f"{site}/learn/", "name": "All AI engineering lessons",
                  "inLanguage": "en", "isPartOf": {"@type": "Course", "name": seo.SITE_NAME, "url": f"{site}/"},
                  "mainEntity": {"@type": "ItemList", "numberOfItems": len(articles), "itemListElement": [
                      {"@type": "ListItem", "position": i + 1, "name": a["title"], "url": f"{site}/learn/{a['slug']}/"} for i, a in enumerate(articles)]}}]
                if site else [])
    d = (f"{len(articles)} free lessons on machine learning basics, RAG, LLMs, agents, MCP, production AI, fine-tuning and multimodal AI, "
         "each with an animated diagram.")
    (learn / "index.html").write_text(page(
        title="All AI Engineering Lessons: RAG, LLMs, Agents, MCP", og_title="All AI engineering lessons", desc=seo.trim(d, 158),
        path="learn/", root="../", body=intro + "".join(sections), ld=ld_index, allow_ads=True, og_type="website", foot=foot_for("../"),
        extra_head=seo.head_meta(site, "learn/", "All AI engineering lessons", seo.trim(d, 158), "website"), **common), encoding="utf-8")

    # Personal dashboard: filled in by account.js once the visitor logs in (MSD Roadmap Accounts plugin on the same domain).
    (out / "dashboard").mkdir(parents=True, exist_ok=True)
    dash_body = ('<div id="acct-dashboard" class="acct-dash" aria-live="polite"><noscript><p>Your dashboard needs JavaScript.</p></noscript></div>'
                 f'<script src="../assets/play/incidents.js?v={version}" defer></script>')
    (out / "dashboard" / "index.html").write_text(page(
        title="Your dashboard | " + seo.SITE_NAME, og_title="Your AI Engineer Roadmap dashboard", desc="Your lessons, quiz cards, game XP, badges and streak.",
        path="dashboard/", root="../", body=dash_body, og_type="website", foot=foot_for("../"),
        extra_head='<meta name="robots" content="noindex,follow">\n', **common), encoding="utf-8")

    hindi = build_hindi.write(out, site, common, foot_for, ROOT, render, page, walks, {a["slug"]: a["title"] for v in by_phase.values() for a in v})
    guides = build_guides.write(out, site, common, foot_for, linker, ROOT, render, page)

    if site:
        urls = [("", None, "1.0", "weekly"), ("learn/", None, "0.9", "weekly"), ("play/", None, "0.8", "weekly"), ("quiz/", None, "0.6", "monthly")]
        urls += [(f"learn/phase-{phase_label(pid, phases)['n']}/", None, "0.8", "weekly") for pid in sorted(by_phase)]
        if gloss_path:
            urls.append((gloss_path, None, "0.7", "monthly"))
        urls += [(f"learn/{a['slug']}/", a["mod"], "0.7", "monthly") for a in articles]
        urls += [(path, mod, "0.9", "monthly") for path, mod in guides] + [(path, mod, "0.8", "monthly") for path, mod, _ in hindi]
        pics = {path: pic for path, _, pic in hindi if pic}
        today = datetime.date.today().isoformat()
        xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">']
        for u, last, prio, freq in urls:
            img = f"<image:image><image:loc>{html.escape(site)}/{seo.OG_IMAGE}</image:loc></image:image>" if u == "" else ""
            if u.startswith("learn/") and (out / u / f"{u.split('/')[1]}-infographic.jpg").exists():
                img = f"<image:image><image:loc>{html.escape(site)}/{u}{u.split('/')[1]}-infographic.jpg</image:loc></image:image>"
            if u in pics:
                img = f"<image:image><image:loc>{html.escape(pics[u])}</image:loc></image:image>"
            xml.append(f"<url><loc>{html.escape(site)}/{u}</loc><lastmod>{last or today}</lastmod><changefreq>{freq}</changefreq><priority>{prio}</priority>{img}</url>")
        xml.append("</urlset>")
        (out / "sitemap.xml").write_text("\n".join(xml) + "\n", encoding="utf-8")
        (out / "robots.txt").write_text(seo.robots(site), encoding="utf-8")
        sects = [("Start here", [(seo.SITE_NAME + ": interactive course", f"{site}/", "The interactive viewer: animations, labs, progress tracking"),
                                 ("All lessons", f"{site}/learn/", f"Index of all {len(articles)} lessons"), ("Quiz", f"{site}/quiz/", "Self-check flash cards for every phase")]
                                + ([("Glossary", f"{site}/glossary/", f"{len(terms)} AI engineering terms in plain English")] if terms else []))]
        for pid in sorted(by_phase):
            phase = phase_label(pid, phases)
            sects.append((f"Phase {phase['n']}: {phase['name']}", [(x["title"], f"{site}/learn/{x['slug']}/", seo.trim(x["one"], 200)) for x in by_phase[pid]]))
        sects.insert(1, ("Guides", [(g["nav"], f"{site}/{g['slug']}/", g["title"]) for g in build_guides.GUIDES]))
        sects.append(("Hindi (हिंदी)", [(x["title"], f"{site}/hi/{k}/", "Lesson in Hindi") for k, x in build_hindi.LESSONS.items()]))
        (out / "llms.txt").write_text(seo.llms_txt(site, summary, sects, [("Source code and demos", repo, "Runnable Python demos with tests, MIT license")]), encoding="utf-8")
        (out / "llms-full.txt").write_text(seo.llms_full(site, summary, articles), encoding="utf-8")
    return len(articles)


def add_head_tags(page_html: str, path: str, extra_nav: bool = True, data: dict = None) -> str:
    """Canonical, Open Graph, Twitter card, JSON-LD and the parent-site link for the interactive home page and the quiz."""
    site = env("SITE_URL")
    parent_url, parent_name = env("PARENT_SITE_URL"), env("PARENT_SITE_NAME") or "Main site"
    page_html = page_html.replace("__HOME_MORE__", home_more(), 1)
    if site:
        m = re.search(r'<meta name="description" content="([^"]*)"', page_html)
        t = re.search(r"<title>([^<]*)</title>", page_html)
        desc = html.unescape(m.group(1)) if m else seo.SITE_NAME
        title = html.unescape(t.group(1)) if t else seo.SITE_NAME
        if path == "":   # a keyword-bearing title and a description that fits in a search result
            title = "AI Engineer Roadmap: Learn RAG, LLMs, Agents and MCP"
            desc = ("Free AI engineering course in 3D pictures: step-by-step lessons, labs and quizzes on RAG, LLM internals, agents, MCP, "
                    "fine-tuning and multimodal AI.")
            page_html = re.sub(r"<title>[^<]*</title>", f"<title>{html.escape(title)}</title>", page_html, count=1)
            page_html = re.sub(r'<meta name="description" content="[^"]*"', f'<meta name="description" content="{html.escape(desc, quote=True)}"', page_html, count=1)
            page_html = re.sub(r'<meta property="og:title" content="[^"]*"', f'<meta property="og:title" content="{html.escape(title, quote=True)}"', page_html, count=1)
        extra = (f'<link rel="canonical" href="{site}/{path}">\n<meta property="og:url" content="{site}/{path}">\n'
                 f'<meta property="og:type" content="website">\n' + seo.head_meta(site, path, title, desc, "website"))
        if path == "" and data:
            extra += "".join(jsonld(j) for j in seo.home_ld(site, data["repo"], env("PARENT_SITE_NAME"), parent_url, data["phases"],
                                                            len(data["lessons"]), len(data["labs"]["meta"])))
        page_html = page_html.replace("</head>", extra + "</head>", 1)
        # the interactive page is script-rendered: give crawlers and no-JS readers the real lesson list too
        if path == "" and data:
            total = sum(len(v) for v in NAV["by_phase"].values())
            page_html = re.sub(r"(<p class=\"lead\">)\d+ free lessons", lambda m: f"{m[1]}{total} free lessons", page_html, count=1)
    ads = env("ADSENSE_CLIENT")
    if ads and "adsbygoogle.js" not in page_html:
        page_html = page_html.replace("</head>", f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={html.escape(ads)}"\n     crossorigin="anonymous"></script>\n</head>', 1)
    if parent_url:
        page_html = page_html.replace('<span class="grow"></span>',
                                      f'<a class="parent-link" href="{html.escape(parent_url)}" rel="noopener">&larr; {html.escape(parent_name)}</a><span class="grow"></span>', 1)
    return page_html
