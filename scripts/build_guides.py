"""Guides that already live in the repo as Markdown, published as pages of their own: what AI engineering is,
how to become an AI engineer (learning paths), projects, and interview questions. Used by build_pages.py."""
import html
import re

import seo

GUIDES = [
    dict(slug="what-is-ai-engineering", files=["docs/what-is-ai-engineering.md"], nav="What is AI engineering?",
         title="What Is AI Engineering? The Job, the Skills, the Tools", h1="What is AI engineering?",
         desc="An AI engineer builds software around ready-made AI models. See the job in plain words, how it differs from machine learning, and where to start.",
         short="An AI engineer builds software that uses an existing AI model, such as Claude or GPT, to do something useful. You mostly do not train models. You connect a model to your data, your tools and your users, and you make sure it behaves."),
    dict(slug="how-to-become-an-ai-engineer", files=["docs/learning-paths.md", "docs/how-to-study.md"], nav="How to become an AI engineer",
         title="How to Become an AI Engineer: 6 Day-by-Day Study Plans", h1="How to become an AI engineer: 6 study plans",
         desc="Six free study plans from one to twelve weeks: build a RAG app, build agents and MCP tools, learn it all, or prepare for an interview. Day by day.",
         short="Learn basic Python, learn how a language model works, build an app that answers from your own documents, then build an agent, test it and put it online. The plans below tell you what to read and what to build each day. They give you skills and projects to show; no course can promise a job."),
    dict(slug="ai-engineer-projects", files=["09-projects/README.md"], nav="AI engineer projects",
         title="AI Engineer Projects: 9 Ideas From Beginner to Advanced", h1="AI engineer projects: 9 ideas for your portfolio",
         desc="Nine AI project ideas with their level and the skills they use, three finished open-source examples to study, and a checklist for a project that counts.",
         short="Pick one project and finish it. A small app that runs, has tests and explains its decisions says more about you than five half-finished ones. Beginners should start with a chat over their own notes."),
    dict(slug="ai-engineer-interview-questions", nav="AI engineer interview questions",
         files=["08-interview-prep/01-llm-fundamentals.md", "08-interview-prep/02-rag.md", "08-interview-prep/03-agents-and-mcp.md", "08-interview-prep/04-evaluation-and-production.md", "08-interview-prep/05-system-design.md"],
         title="AI Engineer Interview Questions and Answers (LLM, RAG, MCP)", h1="AI engineer interview questions and answers",
         desc="{q} AI engineer interview questions with short answers on LLMs, RAG, agents, MCP, evaluation and production, plus {d} system design prompts.",
         short="{q} questions with short answers, and {d} system design prompts. Read a question, answer it aloud for 60 seconds, and only then read the answer. For every answer, prepare one example from something you built."),
]


def links(root: str) -> str:
    """The guides as footer links, so that every lesson points at them."""
    return "".join(f'<a href="{root}{g["slug"]}/">{html.escape(g["nav"])}</a>' for g in GUIDES)


def _clean(md: str) -> str:
    md = re.split(r"\n---\s*\n+<p align", md)[0]                      # the profile footer of the README files
    md = re.sub(r"\n## (?:Even more questions|Share it|If you get stuck)\n.*?(?=\n## |\Z)", "\n", md, flags=re.S)
    md = re.sub(r"^\*\*(?:Next|Prev|Read time|Goal|You've reached the end)\b.*$", "", md, flags=re.M)
    return re.sub(r"<br\s*/?>", " ⏎ ", md.replace("- [ ] ", "- "))


def write(out, site, common, foot, linker, root_dir, render, page) -> list:
    done, where = [], {f: g["slug"] for g in GUIDES for f in g["files"]}
    where.update({"08-interview-prep/README.md": "ai-engineer-interview-questions", "docs/glossary.md": "glossary", "README.md": ""})
    for g in GUIDES:
        parts, toc, count = [], [], [0, 0]
        for n, rel in enumerate(g["files"]):
            f = root_dir / rel

            def href(u, f=f):
                if not re.match(r"^(?:[a-z]+:|#)", u):
                    try:
                        inside = (f.parent / u.partition("#")[0]).resolve().relative_to(root_dir).as_posix()
                    except ValueError:
                        inside = ""
                    phase = re.match(r"(\d\d)-[\w-]+(?:/README\.md)?$", inside)
                    if inside in where:
                        return f"../{where[inside]}/" if where[inside] else "../"
                    if phase and (out / "learn" / f"phase-{int(phase[1])}").exists() and phase[1] not in ("08", "09"):
                        return linker.phase_url(phase[1])
                h = linker.href(u, f)
                return "../learn/" + h[3:] if re.match(r"\.\./[a-z0-9]", h) else h[3:] if h.startswith("../../") else h

            md = _clean(f.read_text(encoding="utf-8"))
            count[0] += len(re.findall(r"^### \d+\. ", md, re.M)); count[1] += len(re.findall(r"^## [A-Z]\. ", md, re.M))
            title, body, t = render(md, href, lambda u: "")
            body = body.replace(" ⏎ ", "<br>").replace("⏎", "")
            if len(g["files"]) > 1:
                name = re.sub(r"^\d+ · ", "", title)
                if n or g["slug"].endswith("questions"):   # a file title becomes a section of the page
                    body = f'<h2 id="part-{n + 1}">{html.escape(name)}</h2>' + body; toc.append((f"part-{n + 1}", html.escape(name)))
                body = re.sub(r'id="(?!part-)([^"]+)"', lambda m: f'id="{m[1]}"' if n == 0 else f'id="p{n + 1}-{m[1]}"', body)
                t = [(h if n == 0 else f"p{n + 1}-{h}", x) for h, x in t]
            parts.append(body); toc += t
        fill = lambda s: s.replace("{q}", str(count[0])).replace("{d}", str(count[1]))  # noqa: E731
        path, dates = g["slug"] + "/", [seo.file_dates(f) for f in g["files"]]
        pub, mod = min(d[0] for d in dates), max(d[1] for d in dates)
        others = "".join(f'<li><a href="../{x["slug"]}/">{html.escape(x["nav"])}</a></li>' for x in GUIDES if x is not g)
        body = (f'<nav class="crumbs" aria-label="Breadcrumb"><a href="../">{seo.SITE_NAME}</a></nav><h1>{html.escape(g["h1"])}</h1>'
                f'<p class="meta-line">Updated <time datetime="{mod}">{mod}</time> · By <a href="{seo.AUTHOR["sameAs"][1]}" rel="noopener author">{seo.AUTHOR["name"]}</a></p>'
                f'<p class="answer-first"><strong>In short:</strong> {html.escape(fill(g["short"]))}</p>'
                '<details class="toc"><summary>On this page</summary><ol>' + "".join(f'<li><a href="#{h}">{x}</a></li>' for h, x in toc) + "</ol></details>"
                + "".join(parts) + f'<h2 id="more">Read next</h2><ul>{others}<li><a href="../learn/">All lessons, step by step in pictures</a></li><li><a href="../play/">AI On-Call, the game</a></li></ul>')
        ld = []
        if site:
            ld = [{"@context": "https://schema.org", "@type": "Article", "headline": g["h1"], "description": fill(g["desc"]), "url": f"{site}/{path}", "mainEntityOfPage": f"{site}/{path}",
                   "author": seo.AUTHOR, "datePublished": pub, "dateModified": mod, "inLanguage": "en", "image": f"{site}/{seo.OG_IMAGE}", "isAccessibleForFree": True},
                  {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                      {"@type": "ListItem", "position": 1, "name": seo.SITE_NAME, "item": f"{site}/"}, {"@type": "ListItem", "position": 2, "name": g["nav"], "item": f"{site}/{path}"}]}]
        (out / g["slug"]).mkdir(exist_ok=True)
        (out / g["slug"] / "index.html").write_text(page(
            title=g["title"], og_title=g["title"], desc=fill(g["desc"]), path=path, root="../", body=body, ld=ld, allow_ads=True, foot=foot("../"),
            extra_head=seo.head_meta(site, path, g["title"], fill(g["desc"]), "article", pub, mod), **common), encoding="utf-8")
        done.append((path, mod))
    return done
