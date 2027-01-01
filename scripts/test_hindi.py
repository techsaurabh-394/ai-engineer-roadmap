"""Checks for the Hindi lessons and the "From a real project" notes, without building the site."""
import pathlib
import re
import sys

import pytest

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_hindi  # noqa: E402
import project_notes  # noqa: E402

ROOT = HERE.parent
SLUGS = {re.sub(r"^\d+-", "", p.stem) for p in ROOT.glob("0*/topics/*.md")}
NEED = ("title", "seo", "desc", "short", "start", "why", "how", "example", "mistakes", "recap", "qa", "steps")


@pytest.mark.parametrize("slug", list(build_hindi.LESSONS))
def test_hindi_lesson_is_complete(slug):
    lesson = build_hindi.LESSONS[slug]
    assert slug in SLUGS
    assert all(lesson.get(k) for k in NEED)
    assert re.search(r"[\u0900-\u097f]", lesson["title"])
    assert len(lesson["seo"]) <= 62 and 90 <= len(lesson["desc"]) <= 175
    assert (ROOT / "docs" / "infographics" / "hi" / f"{slug}.jpg").exists()


@pytest.mark.parametrize("slug", list(project_notes.NOTES_BY_LESSON))
def test_project_note_links_to_fixed_lines(slug):
    assert slug in SLUGS
    links = re.findall(r"https://github\.com/[^\s\"')]+", str(project_notes.NOTES_BY_LESSON[slug]))
    assert links
    assert all(re.search(r"/blob/[0-9a-f]{40}/", u) for u in links if "/blob/" in u)
