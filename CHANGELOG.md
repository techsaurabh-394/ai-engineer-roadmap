# Changelog

All notable changes to this repository are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). This repository has no version numbers or releases; entries are grouped by date.

## [Unreleased]

### Changed

- **The article comes first again.** Each lesson page shows its full text in the original order, and the 3D picture stands beside it. It follows
  the section being read, can be stepped by hand, and opens full screen on request. On phones it is a small card in the text.
- **Full-width reading.** The lesson list is hidden until "All lessons" is pressed, on every page.
- New in each lesson: "Why do we need it?" (`scripts/walk_why.txt`), "In one picture", and "Words to know" from the glossary.
- The 3D picture rests after 30 seconds without a new step, to save battery.

### Added

- **Ten lessons in Hindi** at `/hi/`, with their own 3D steps, interview answers and share pictures. English and Hindi pages point to each
  other for search engines. Code: `scripts/build_hindi.py`, `scripts/hindi_a.py`, `scripts/hindi_b.py`.
- **"From a real project" boxes** in 14 lessons. Each fact comes from the code of an open-source project by the author and links to the
  exact lines. Code: `scripts/project_notes.py`.
- **Every lesson is a 3D walk.** All lessons open with a step-by-step scene: an everyday picture, what it is, why we need it, how it
  works, what goes wrong, a quick check and what to answer in an interview. The full article follows below. Addresses are unchanged.
  Code: `scripts/walk_build.py`, `scripts/walks_hand.py`, `scripts/walk_plain.txt`, `scripts/walk_why.txt`, `scripts/site/walk/`.
- **An infographic for every lesson.** Pictures with the steps in full sentences, also used as the share picture and listed in the
  sitemap. Code: `scripts/make_infographics.cjs`, files in `docs/infographics/`.
- **Four guides as pages:** what AI engineering is, how to become an AI engineer (six study plans), projects, and interview questions.
  They were Markdown files in this repo before. Code: `scripts/build_guides.py`.
- **Quiz cards on every lesson page that has checkpoint questions.** Same spaced-repetition boxes as the full quiz. Code: `scripts/site/lessonquiz.js`.
- **A logo.** Three rising steps, as SVG, favicon, phone icon and web manifest. Files: `scripts/site/brand/`.
- **The front page lists every lesson** by phase and answers five first questions, in the HTML itself.
- **AI On-Call in 3D, without typing.** The broken system is a scene, and every move is a button. Commands still work.
  Code: `scripts/site/play/stage.js`.

- **A share picture for AI On-Call.** Links to `/play/` on LinkedIn, X and WhatsApp now show the game instead of a text-only card.

- **Accounts and a personal dashboard.** Visitors can log in with their email: they get a 6-digit code, no password. Their lesson,
  quiz and AI On-Call progress (XP, badges, streak, best runs) is saved to their account and merged with what is already in the
  browser, so it follows them to every device. The new `/dashboard/` page shows lessons done per phase, quiz cards known and due,
  game rank and XP, incidents solved with stars, badges, and a "Continue" link. Lessons stay public; only the dashboard needs a login.
  The backend is the "MSD Roadmap Accounts" WordPress plugin on mernstackdev.com (same domain, no CORS); without it, every account
  control hides itself and progress stays in the browser as before. Code: `scripts/site/account.js`.
- **Player card in AI On-Call.** The hub shows who is playing and whether progress is synced, and a chip next to the clock keeps your
  rank and XP in view during an incident.

- **Phase 5 · "Framework vs raw code"** (`05-frameworks/topics/09-framework-vs-raw-code.md`): a direct side-by-side
  comparison of the same small task (fetch then summarize) written with no framework versus with this phase's own
  pipe-syntax demo (`fw_mini_chain.py`), plus a raw-retry-loop vs retry-decorator comparison, and a concrete decision
  rule (reach for a framework once a task needs 3+ of: branching, retries, observability, swappable providers,
  multi-agent coordination). One new animation, 3 new interview questions. The roadmap now has 145 topics, 142
  animations and 161 checkpoint questions.

### Fixed

- Interview answers showed raw `<details>` code on all lesson pages. They are click-to-open boxes now.
- Plain web addresses in "Go deeper" lists are links now, so every lesson links to its sources.

- AI On-Call: locked incident cards and the coach's step label in dark mode now meet WCAG AA contrast.

### Changed

- **Search titles.** Every lesson page has a title written for the words people search ("HNSW Explained: How Vector Search Finds
  Neighbours Fast" instead of "HNSW | AI Engineer Roadmap"). The heading on the page is unchanged. Code: `scripts/search_titles.py`.

- **Light by default.** A first visit opens in the light theme, whatever the device's setting, and so do visitors without
  JavaScript. A visitor who picks dark keeps it (also when they picked it on mernstackdev.com), and "auto" (follow the device) is
  still one of the toggle's three choices. The toggle now goes light, dark, auto.
- **New look, matching mernstackdev.com.** Crisp white cards on a cool off-white in light mode and deep navy in dark mode, brand rose as the accent, Bricolage Grotesque headings and JetBrains Mono
  code, served from `scripts/site/fonts/` (no third-party font request), glass cards, a soft aurora background and calm entrance motion
  that turns off for visitors who ask for reduced motion. All 141 animations use the same palette (the colour names in the specs are
  unchanged: "teal" is drawn as the brand rose and "pink" as violet). The theme choice is shared with mernstackdev.com on the same domain.
- **One shell for every page.** Articles, phase pages, the glossary and the lesson list now have the same top bar and sidebar as the
  interactive page, with every topic grouped by phase, search with `/`, a mobile menu, progress ticks and bookmark stars.
- **Mark as complete and Bookmark on every article.** They write to the same browser store as the interactive page, so progress made on
  either side shows on both.
- **Redesigned views:** a segmented top navigation (Lessons, Topics, Roadmap, Quiz, Articles), a hero with a grid texture, colour-coded progress tiles,
  a Roadmap timeline with phase-coloured numbered nodes, segmented filters on the Topics page, a numbered step list on lessons, and articles
  without the repeated level and time line.
- **Syllabus map on the home page:** every lesson as one square, by phase, with completed and bookmarked states and a tooltip.
- New files: `scripts/site/design.css` (the brand layer), `scripts/site/chrome.js` (shell for the static pages), `scripts/site/fonts/`.

### Added

- **AI On-Call, a game at `/play/`.** You are the on-call AI engineer: read the logs, trace failing requests through the pipeline, stage a
  fix, replay saved traffic and deploy once every service level is green. Three incidents to start: a guided training drill, a support bot
  with three hidden causes (oversized chunks, product codes that dense search misses, high temperature) and a research agent that burned
  the budget (no stop rule, retry storms, prompts that grow every step). Incidents are deterministic simulations in
  `scripts/site/play/incidents.js` with several valid fixes each; `scripts/test_play.py` checks every one is a fair puzzle. Ten badges with
  drawn artwork, XP and ranks, a daily streak, a shareable result, a "How to play" panel and tappable commands for phones. Progress is saved
  in the browser. The game page carries no ads: AdSense policy warns against ads next to game controls. New files: `scripts/build_play.py`, `scripts/site/play/`, `docs/ai-on-call.md`.
- **Phase 11 · Agent Engineering** (`13-agent-engineering/`, 6 topics): context compaction for long-running agents, sandboxing agent tools, evaluating tool use and trajectories (pass@k versus pass^k), agent-to-agent protocols (A2A), durable runs with idempotency keys, and budgets with loop detection. Six offline standard-library demos with 37 tests, six animations and 18 quiz questions. The roadmap now has 144 topics in 12 phases (Phase 0 to 11), 141 animations, 433 topic interview questions and 158 quiz cards. Every number in the lessons is copied from a demo's real output; the A2A demo is a teaching model of a protocol that is still changing.
- **Phase 10 · Frontier AI Engineering** (`12-frontier-ai/`, 6 topics): reasoning models and test-time compute, context engineering and prompt caching, speculative decoding, preference tuning (RLHF and DPO), distillation and synthetic data, and evaluating generative models (pass@k, bootstrap intervals, contamination). Six offline standard-library demos with 39 tests, six animations and 18 quiz questions. The roadmap now has 138 topics in 11 phases (Phase 0 to 10), 135 animations, 415 topic interview questions and 140 quiz cards. Every number in the lessons is copied from a demo's real output.
- **SEO and generative-engine (GEO) pass.** One page per phase (`/learn/phase-N/`) with outcomes and a lesson list, a glossary page marked up as
  `DefinedTermSet`, a "Related lessons" block and visible update date on every lesson, an "In short" answer box, FAQ structured data built from each
  lesson's own three interview questions, `TechArticle` with real git dates and word count, Open Graph and Twitter cards with an image, a crawlable
  lesson list for the JavaScript home page, `lastmod` from git in `sitemap.xml`, `llms.txt` and `llms-full.txt`, titles kept to 60 characters and
  descriptions cut at a sentence. All from `scripts/seo.py`, with 13 tests in `scripts/test_seo.py`. `deploy/` has the server rules (WordPress folder fix,
  root `robots.txt` and `llms.txt` additions) that a static build cannot apply itself.
- **Phase 8 · Fine-tuning** (`10-fine-tuning/`, 7 topics) and **Phase 9 · Multimodal AI** (`11-multimodal-ai/`, 7 topics), so the roadmap now has 132 topics in 10 phases (Phase 0 to 9), 129 animations, 396 topic interview questions and 122 quiz cards. Phase 8: prompting vs RAG vs fine-tuning with a break-even calculation, supervised and instruction tuning with loss masking, dataset preparation, LoRA in depth, QLoRA, training pipelines and hyperparameters, and evaluation including DPO. Phase 9: vision-language models, how models see images, audio and speech-to-text, text-to-speech, video understanding, CLIP and multimodal embeddings, and multimodal RAG. Each phase has four offline standard-library demos with tests, an animation per lesson and its own quiz questions. Numbers in the lessons are copied from the demos' real output; external references are limited to the original papers and official docs.
- **Three new interactive labs.** *Agent loop lab*: step through a scripted model, tool calls and results, with a human-approval gate, a step limit, a missing tool, a failing tool and a loop that never ends. *MCP lab*: the exact JSON-RPC messages of a client and server for the handshake, tool discovery, calls, resources and prompts, plus six common mistakes and a box to write your own request. *Request lifecycle lab*: replay four traffic patterns through the real TTLCache and token-bucket classes on a virtual clock and see hit rate, rejections, latency and spend change as you move the sliders. All three run JavaScript ports (`scripts/site/core/sims.js`) of `agent_trace.py`, `mcp_session.py`/`mcp_mini_jsonrpc.py` and `prod_request_sim.py`, and `scripts/test_site_parity.py` compares each port with its Python original.
- `docs/learning-paths.md` now has a 10-week full roadmap (Phase 0 as an optional warm-up, Phases 8 and 9 as weeks 8 and 9). `assets/learning-path.svg` was redrawn with all ten phases and the real topic counts.
- **All topics page** (`#topics`): every lesson as a card with search and filters for phase, level, "has a lab", "not done yet" and bookmarked. **Quick search** with Ctrl/Cmd + K that jumps to any lesson or lab with the keyboard. Reading-progress bar, back-to-top button, a calmer header and hover states.
- `build_pages.py` adds the AdSense script (`ADSENSE_CLIENT`) to the interactive page, the quiz and every article, once each, and a link back to the parent site. The site is also published at https://mernstackdev.com/ai-roadmap/ (build with `SITE_URL=https://mernstackdev.com/ai-engineer-roadmap`). The footer no longer claims "no tracking", because ads from the host can set cookies.
- **RAG pipeline lab** (`#lab/ragpipe`): ask a question and click, play, pause, step back and reset through seven stages (question, query processing, embedding, vector search, reranking, context, answer). Every stage shows its input and output and is labelled "real computation" or "simulated". Chunk size, k and the number of chunks sent to the model are sliders. The maths is `01-rag-foundations/code/rag_pipeline.py` (8 tests) and a JavaScript port (`scripts/site/core/ragpipe.js`) that a parity test compares with the Python on 24 query and chunk-size combinations.
- **Learning progress on the Pages site** (browser only, localStorage): mark lessons as completed, bookmarks, recently visited, a progress dashboard on the home page with quiz stats and a reset button, a level filter and bookmark filter in the lesson list, an "On this page" jump bar and related lessons on every lesson.
- **Plain-HTML article for every topic** at `/learn/<topic>/` (118 pages) so search engines and no-JavaScript readers get the full lesson text. With `SITE_URL` set the build adds canonical links, Open Graph URLs, JSON-LD (TechArticle, Course, BreadcrumbList), `sitemap.xml` and `robots.txt`. Optional `PARENT_SITE_NAME`, `PARENT_SITE_URL` and `ADSENSE_CLIENT` (articles only, never the interactive lessons or quiz) are read from the environment. The Pages workflow sets `SITE_URL`.
- **Phase 0 · ML Foundations** (`00-ml-foundations/`, optional, 5 topics, so the roadmap now has 118 topics and 354 topic interview questions): [AI, Machine Learning and Deep Learning](00-ml-foundations/topics/01-ai-ml-deep-learning.md), [Loss and Gradient Descent](00-ml-foundations/topics/02-loss-and-gradient-descent.md), [Neurons and Forward Propagation](00-ml-foundations/topics/03-neurons-and-forward-propagation.md), [Backpropagation](00-ml-foundations/topics/04-backpropagation.md) and [Overfitting and Regularization](00-ml-foundations/topics/05-overfitting-and-regularization.md). Each has hand-worked numbers copied from three offline standard-library demos with tests (`ml_gradient_descent.py`, `ml_tiny_network.py` with a finite-difference gradient check, `ml_overfitting.py`), one animation (115 in total), and 15 checkpoint quiz questions in the phase README. The build scripts, CI and `pytest.ini` now include Phase 0 (`scripts/anim_specs_d.py` holds its animations).
- **Full lesson text on every animation page of the Pages site.** Under the step-by-step animation each lesson now has a "Read it properly" section with the whole topic page: an on-this-page list, a **Key formulas** box, what it is in plain words, how it works step by step, worked examples with the numbers, diagrams (drawn as plain boxes, no external library), tables, copyable code, common mistakes, a recap and the interview questions with hidden answers. `scripts/md_render.py` turns the topic Markdown into safe HTML at build time (no dependencies), so the site and the GitHub pages cannot drift apart. 3 tests in `scripts/test_md_render.py` check that all 113 topics render without leftover Markdown.
- A **Roadmap** page on the Pages site (`#roadmap`, linked from the top bar and the home page). It shows all seven phases as one timeline. Each phase says why it exists, what you can do after it, the ideas you will meet, which labs and runnable demos belong to it, and what to know before you start, with a button to start or continue. Lesson counts, reading times and level mixes are computed from the real lessons at build time. The wording lives in `scripts/roadmap_data.py`, and 5 tests in `scripts/test_roadmap.py` check that every demo file and lab it names exists and sits in the right phase.
- Interactive quizzes at `/quiz/` on the Pages site: the 75 checkpoint questions of Phases 1 to 7 as flash cards (think, reveal, mark "I knew it" or "Not yet", review the ones you missed), with a tab per phase, keyboard shortcuts and progress kept in the browser (localStorage; nothing is sent anywhere). It is self-assessment, because the answers are free text and are not graded. The questions are read from the phase READMEs by `scripts/quiz_core.py`, so the READMEs stay the single source and the three formats used there all parse. `scripts/build_quiz.py` builds the page and `build_site.py` calls it. 7 tests in `scripts/test_quiz.py` (also run by `pytest`) check the counts, all three README shapes, that answer links point at real files, and that text is escaped. The animation viewer has a Quizzes link.

### Changed
- All 113 topic pages now follow one beginner-friendly shape: a **Before you start** line that links the pages to read first, a **Words to know** list that defines every term, a **Worked example** that follows one small case number by number (taken from the repo's own demos), and a three-point **Recap**. Reading times were raised to match and `docs/learning-paths.md` was regenerated (992 minutes in total).
- `00-start-here/README.md` explains the shape of a topic page and how to master a topic.
- Fixed one wrong number: the mean in the monitoring page's code comment is 517.5, not 507.5.

### Added
- Six deeper LLM topics in Phase 3 (the roadmap now has 113 topics and 339 topic interview questions), each with an offline standard-library demo and tests: [How an LLM Works End to End](03-llm-concepts/topics/21-how-an-llm-works-end-to-end.md), [Q, K and V Explained From Scratch](03-llm-concepts/topics/22-qkv-explained-from-scratch.md), [Inside a Transformer Block](03-llm-concepts/topics/23-inside-a-transformer-block.md), [How LLMs Are Trained](03-llm-concepts/topics/24-how-llms-are-trained.md), [Modern Attention Variants](03-llm-concepts/topics/25-modern-attention-variants.md) and [Mixture of Experts and Scaling Laws](03-llm-concepts/topics/26-mixture-of-experts-and-scaling-laws.md).
- Path F in `docs/learning-paths.md`: a 7-day "inside the LLM" route. Phase 3 README gains a beginner-first reading order, 4 new exercises and 5 new checkpoint quiz questions. Fifteen glossary terms added (Q/K/V, logit, residual, LayerNorm, cross-entropy, GQA, RoPE, MoE and more).
- 13 new practice questions (Part 9 in `docs/practice.md`, Q49 to Q61, easy to hard) for the six new topics. Every number was computed with the demo code. The page now has 61 questions; the score is out of 60.
- Six new topics, from basic to advanced, each with an offline standard-library demo and tests (the roadmap now has 107 topics and 321 topic interview questions):
  - Phase 3: [Calling an LLM API](03-llm-concepts/topics/16-calling-an-llm-api.md) (beginner), [Structured Outputs](03-llm-concepts/topics/17-structured-outputs.md) and [Quantization](03-llm-concepts/topics/18-quantization.md) (intermediate), [LoRA and PEFT](03-llm-concepts/topics/19-lora-and-peft.md) and [Inference Serving and Batching](03-llm-concepts/topics/20-inference-serving-and-batching.md) (advanced).
  - Phase 2: [LLM-as-a-Judge](02-advanced-rag/topics/21-llm-as-a-judge.md) (advanced).
- Path E in `docs/learning-paths.md`: an 8-day "LLM builder" route from the first API call to serving. `scripts/gen_learning_paths.py` now reads the topic counts and phase sizes from the files instead of hard-coding them.
- Seven glossary terms (backoff, structured output, quantization, LoRA, continuous batching, LLM-as-a-judge, Cohen's kappa).
- `docs/what-is-ai-engineering.md`: a 5-minute, no-code introduction for complete beginners.
- `docs/learning-paths.md`: four day-by-day plans (RAG app, agents and MCP, full 8 weeks, interview week). Reading times are summed from the topic pages (725 minutes for all 101 topics).
- `docs/practice.md`: 47 practice questions with answers (warm-up, RAG, LLM concepts, agents and MCP, production, calculations, run-the-demo, design scenarios) plus build challenges. Every number was computed with code.
- Seven new glossary terms (fine-tuning, hit@k, MRR, RRF, ANN, stride, rate limit).
- Topic 15 in Phase 3: [Fine-Tuning](03-llm-concepts/topics/15-fine-tuning.md), with a standard-library demo that checks a fine-tuning dataset (`llm_finetune_data.py`) and 8 tests. The roadmap now has 101 topics and 303 topic interview questions.
- `scripts/gen_learning_paths.py`, which regenerates `docs/learning-paths.md`, and a CI job that fails when the committed page is out of date.
- Six new SVG diagrams in `assets/`: learning path, big picture, RAG end to end, workflow vs agent, interview roadmap, production checklist.
- `docs/how-to-study.md` and `docs/glossary.md`.
- Issue templates for new topic ideas and broken links.
- A CI job that fails when a link to a local file in a Markdown page is broken.
- `CHANGELOG.md`.

### Changed
- README redesigned: badges, a "Start in 5 minutes" block with real output, a per-phase "What you'll need" table, a progress table, and an SVG overview replacing the Mermaid chart.
- Corrected claims that did not match the repo: demos use only the standard library (topic-page snippets and the optional `anthropic` package do not), 08-interview-prep has 43 questions plus 4 system-design prompts (not 47 questions), `mcp-notes-server` has 6 tools (not 4), and Phase 7 demos need no Docker, Redis or Kubernetes.
- The five existing SVGs gained a `<title>`, a `<desc>`, and a reduced-motion rule that turns their animation off for visitors who ask for less motion.
- Fixed a broken DeepEval link in the RAG Evaluation topic.
- `CONTRIBUTING.md`, the pull request template and `CITATION.cff` updated.

## [2026-10-22]

### Changed
- Fixed library snippets after testing them against current releases.
- Restructured the repository into 7 phases with 100 beginner-friendly topics, each with code, tests and interview questions.

### Added
- Phase 6 TypeScript MCP example, interview prep (08), projects (09), CI, link-check and stale-issue workflows.

## [Initial commit]

### Added
- Initial repository.

[Unreleased]: https://github.com/techsaurabh-394/ai-engineer-roadmap/compare/47b5212...HEAD
