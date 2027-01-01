"""Hindi versions of ten lessons: /hi/ and /hi/<lesson>/. The text is in hindi_a.py and hindi_b.py, written by hand.
The 3D scene is the English one with its words swapped. Used by build_pages.py."""
import copy
import html
import pathlib
import re
import shutil

import hindi_a
import hindi_b
import seo
import walk_build

LESSONS = {**hindi_a.A, **hindi_b.B}
WORDS = hindi_b.WORDS
DATE = "2027-01-01"
TAGS = {"start": "ऐसे सोचिए", "problem": "ज़रूरत क्यों है", "idea": "यह क्या है", "why": "ज़रूरत क्यों है", "answer": "क्या जवाब दें", "build": "यह कैसे काम करता है", "numbers": "असली अंकों के साथ", "breaks": "क्या गलत होता है", "check": "खुद जाँचिए", "recap": "याद रखें"}
HUB_TITLE, HUB_DESC = "AI हिंदी में सीखें: 10 मुफ़्त lessons, 3D चित्रों के साथ", "AI को हिंदी में शुरू से सीखें: RAG, embeddings, tokens, AI agents और MCP। 10 मुफ़्त lessons, 3D चित्र, उदाहरण और इंटरव्यू के जवाब।"


def swap(x):
    if isinstance(x, str):
        return WORDS.get(x, x)
    if isinstance(x, list):
        return [swap(i) for i in x]
    if isinstance(x, tuple):
        return tuple(swap(i) for i in x)
    return {k: swap(v) for k, v in x.items()} if isinstance(x, dict) else x


def hindi_walk(slug: str, walk: dict) -> dict:
    L, w = LESSONS[slug], copy.deepcopy(walk)
    if len(L["steps"]) != len(w["steps"]):
        raise SystemExit(f"Hindi {slug}: {len(L['steps'])} steps, the scene has {len(w['steps'])}")
    w["nodes"], w["links"], w["meters"] = swap(w["nodes"]), swap(w.get("links", [])), swap(w.get("meters", []))
    for i, (old, new) in enumerate(zip(w["steps"], L["steps"])):
        s = dict(tag=old["tag"], s=new[0], t=new[1], scene=swap(old.get("scene", {})), m=swap(old.get("m", {})), p=[])
        if old["tag"] == "check":
            s["quiz"] = [(t, ok, say) for t, ok, say in new[3]]
        elif old["tag"] == "answer":
            s["say"] = new[2].strip("“”")
        else:
            s["p"] = [new[2]]
        w["steps"][i] = s
    return w


def render_walk(slug, w, title):
    out, en = walk_build.render(slug, w, title), walk_build.TAGS
    for s in w["steps"]:
        out = out.replace(f'<p class="w-tag">{en[s["tag"]]}</p>', f'<p class="w-tag">{TAGS[s["tag"]]}</p>')
    return out.replace("<b>Say it like this</b>", "<b>ऐसे बोलें</b>").replace('aria-label="Choose an answer"', 'aria-label="जवाब चुनिए"').replace(", step by step", ", एक-एक कदम")


def alternates(site: str, slug: str) -> str:
    """The pair of addresses that tells search engines which language is where. Both pages carry the same three lines."""
    en, hi = f"{site}/learn/{slug}/", f"{site}/hi/{slug}/"
    return "".join(f'<link rel="alternate" hreflang="{code}" href="{u}">\n' for code, u in (("en", en), ("hi", hi), ("x-default", en))) if site else ""


def write(out: pathlib.Path, site, common, foot, root_dir, render, page, walks, titles) -> list:
    done, order = [], list(LESSONS)
    h2 = lambda i, t: f'<h2 id="{i}">{t}</h2>'  # noqa: E731
    li = lambda xs: "<ul>" + "".join(f"<li>{walk_build.rich(x)}</li>" for x in xs) + "</ul>"  # noqa: E731
    for n, slug in enumerate(order):
        L = LESSONS[slug]
        d = out / "hi" / slug
        d.mkdir(parents=True, exist_ok=True)
        w = hindi_walk(slug, walks[slug])
        shot, figure, img = root_dir / "docs" / "infographics" / "hi" / f"{slug}.jpg", "", None
        if shot.exists():
            shutil.copyfile(shot, d / f"{slug}-hindi.jpg")
            img = f"hi/{slug}/{slug}-hindi.jpg"
            alt = L["title"] + " " + "; ".join(t for t, _ in L["how"])
            figure = h2("watch-it", "एक चित्र में") + f'<figure class="info"><img src="{slug}-hindi.jpg" width="1200" height="630" loading="lazy" decoding="async" alt="{html.escape(alt, quote=True)}"></figure>'
        example = render("# x\n" + L["example"], lambda u: u, lambda u: "")[1]
        full = (h2("explain-it-like-im-new", "आसान भाषा में समझें") + f'<p>{walk_build.rich(L["start"])}</p>'
                + h2("why", "इसकी ज़रूरत क्यों है?") + f'<dl class="why"><div><dt>इसके बिना</dt><dd>{walk_build.rich(L["why"][0])}</dd></div><div><dt>इसके साथ</dt><dd>{walk_build.rich(L["why"][1])}</dd></div></dl>'
                + figure + h2("how-it-works", "यह कैसे काम करता है?") + "<ol>" + "".join(f"<li><strong>{walk_build.rich(t)}.</strong> {walk_build.rich(x)}</li>" for t, x in L["how"]) + "</ol>"
                + h2("code-example", "उदाहरण") + example + h2("common-mistakes", "आम गलतियाँ") + li(L["mistakes"]) + h2("recap", "याद रखें") + li(L["recap"])
                + h2("interview-questions", "इंटरव्यू के सवाल और जवाब") + "".join(f'<p><strong>{i}. {walk_build.rich(q)}</strong></p><details class="qa"><summary>जवाब देखें</summary><p>{walk_build.rich(a)}</p></details>' for i, (q, a) in enumerate(L["qa"], 1))
                + h2("more", "आगे पढ़ें") + f'<p>Code, बड़े उदाहरण और असली project के साथ पूरा lesson अंग्रेज़ी में है: <a href="../../learn/{slug}/" hreflang="en" lang="en">{html.escape(titles[slug])}</a></p>')
        prev, nxt = (order[n - 1] if n else None), (order[n + 1] if n + 1 < len(order) else None)
        pager = '<nav class="pager" aria-label="हिंदी lessons">' + (f'<a href="../{prev}/"><span>पिछला</span>{LESSONS[prev]["title"]}</a>' if prev else "<span></span>") + (f'<a class="next" href="../{nxt}/"><span>अगला</span>{LESSONS[nxt]["title"]}</a>' if nxt else "<span></span>") + "</nav>"
        path = f"hi/{slug}/"
        body = (f'<div class="lead"><nav class="crumbs" aria-label="Breadcrumb"><a href="../../">{seo.SITE_NAME}</a> / <a href="../">हिंदी</a></nav><h1>{html.escape(L["title"])}</h1>'
                f'<p class="meta-line">हिंदी · अपडेट: <time datetime="{DATE}">{DATE}</time> · <a href="{seo.AUTHOR["sameAs"][1]}" rel="noopener author">{seo.AUTHOR["name"]}</a></p>'
                f'<p class="answer-first"><strong>संक्षेप में:</strong> {walk_build.rich(L["short"])}</p>'
                f'<div class="cta"><a class="primary" href="#steps" data-open-walk>{len(w["steps"])} कदमों में देखें</a><a href="../../learn/{slug}/" hreflang="en" lang="en">Read in English</a></div></div>'
                f'<aside class="side3d" id="steps" aria-label="3D चित्र में lesson">{render_walk(slug, w, L["title"])}</aside><div class="full" id="full">{full}{pager}</div>')
        ld = []
        if site:
            url = f"{site}/{path}"
            ld = [{"@context": "https://schema.org", "@type": "TechArticle", "headline": L["title"], "description": L["desc"], "url": url, "mainEntityOfPage": url, "inLanguage": "hi", "author": seo.AUTHOR,
                   "datePublished": DATE, "dateModified": DATE, "image": f"{site}/{img or seo.OG_IMAGE}", "isAccessibleForFree": True, "translationOfWork": {"@type": "TechArticle", "@id": f"{site}/learn/{slug}/"}},
                  {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i, "name": nm, "item": u} for i, (nm, u) in enumerate(((seo.SITE_NAME, f"{site}/"), ("हिंदी", f"{site}/hi/"), (L["title"], url)), 1)]}]
        (d / "index.html").write_text(page(title=L["seo"], og_title=L["seo"], desc=L["desc"], path=path, root="../../", body=body, ld=ld, allow_ads=True, foot=foot("../../"), walk=True, lang="hi",
                                           extra_head=alternates(site, slug) + seo.head_meta(site, path, L["seo"], L["desc"], "article", DATE, DATE, None, img, L["title"]).replace('"en_US"', '"hi_IN"').replace('property="og:locale" content="en"', 'property="og:locale" content="hi_IN"'), **common), encoding="utf-8")
        done.append((path, DATE, f"{site}/{img}" if img else ""))
    rows = "".join(f'<li><a href="{s}/">{html.escape(LESSONS[s]["title"])}</a><p>{walk_build.rich(LESSONS[s]["short"])}</p></li>' for s in order)
    body = (f'<nav class="crumbs" aria-label="Breadcrumb"><a href="../">{seo.SITE_NAME}</a></nav><h1>AI हिंदी में सीखें</h1>'
            f'<p class="answer-first"><strong>शुरुआत यहाँ से करें:</strong> ये {len(order)} lessons AI की सबसे ज़रूरी बातें शुरू से समझाते हैं। हर lesson में 3D चित्र, रोज़मर्रा का उदाहरण, आम गलतियाँ और इंटरव्यू के जवाब हैं। Technical शब्द अंग्रेज़ी में रखे हैं, क्योंकि नौकरी और इंटरव्यू में वही सुनने को मिलेंगे।</p>'
            f'<h2 id="lessons">इस क्रम में पढ़ें</h2><ol class="lesson-list hi-list">{rows}</ol>'
            '<h2 id="english">अंग्रेज़ी में आगे</h2><p>सभी lessons, labs और quiz अंग्रेज़ी में हैं: <a href="../learn/" hreflang="en" lang="en">All lessons in English</a></p>')
    ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "url": f"{site}/hi/", "name": HUB_TITLE, "description": HUB_DESC, "inLanguage": "hi"}] if site else []
    (out / "hi" / "index.html").write_text(page(title=HUB_TITLE, og_title=HUB_TITLE, desc=HUB_DESC, path="hi/", root="../", body=body, ld=ld, allow_ads=True, foot=foot("../"), lang="hi",
                                                extra_head=seo.head_meta(site, "hi/", HUB_TITLE, HUB_DESC, "website", DATE, DATE).replace('property="og:locale" content="en"', 'property="og:locale" content="hi_IN"'), **common), encoding="utf-8")
    return [("hi/", DATE, "")] + done
