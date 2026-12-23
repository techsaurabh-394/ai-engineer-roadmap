/* Agent memory lab: short-term, long-term, episodic and semantic memory, side by side.
   Maths/logic: scripts/site/core/memory.js (a tested port of agent_memory.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, MEM = AIER.memory;
  AIER.labs = AIER.labs || {};

  var SAMPLE_NOTES = [
    "The deploy script lives in scripts/deploy.sh",
    "Staging database password rotates every 30 days",
    "Paris is the capital of France",
    "Invoice numbers start with INV"
  ];
  var SAMPLE_EPISODES = [
    { task: "deploy to staging", actions: ["run tests", "deploy"], outcome: "failure", lesson: "run migrations before deploy" },
    { task: "write report", actions: ["draft", "review"], outcome: "success", lesson: "" },
    { task: "deploy to staging", actions: ["run tests", "migrate", "deploy"], outcome: "success", lesson: "" }
  ];
  var SAMPLE_FACTS = [["user", "name", "Asha"], ["user", "timezone", "IST"], ["user", "city", "Delhi"]];
  var MSG_START = { "07-memory": "stm", "08-short-term-memory": "stm", "09-long-term-memory": "ltm", "10-semantic-memory": "sem", "11-episodic-memory": "epi" };

  AIER.labs.memory = {
    mount: function (el, ctx) {
      var st = { which: (ctx.lesson && MSG_START[ctx.lesson.name]) || "stm", stmMax: 3, ltmQuery: "where is the deploy script", episodeQuery: "deploy staging" };

      // ---- short-term memory ----
      var stmMsgs = [];
      for (var i = 0; i < 6; i++) stmMsgs.push(["user", "message " + i]);
      var stmSlider = ui.slider({ label: "Window size (max messages kept)", min: 1, max: 6, step: 1, value: st.stmMax, oninput: function (v) { st.stmMax = v; renderStm(); } });
      var stmList = h("ol.chunk-list");

      function renderStm() {
        var stm = new MEM.ShortTermMemory(st.stmMax);
        stmMsgs.forEach(function (m) { stm.add(m[0], m[1]); });
        var kept = stm.messages();
        ui.clear(stmList);
        stmMsgs.forEach(function (m, idx) {
          var isKept = kept.some(function (k) { return k.content === m[1]; });
          stmList.appendChild(h("li.chunk" + (isKept ? ".c0" : ""), { style: { opacity: isKept ? 1 : 0.35 } },
            h("p.hd", h("span", m[0] + " #" + idx), h("span", isKept ? "in the window" : "fell off the front")),
            h("p.txt", m[1])));
        });
      }

      // ---- long-term memory ----
      var ltmInput = h("input.textin", { type: "text", value: st.ltmQuery });
      ltmInput.addEventListener("input", function () { st.ltmQuery = ltmInput.value; renderLtm(); });
      var ltmResults = h("div");

      function renderLtm() {
        var ltm = new MEM.LongTermMemory();
        SAMPLE_NOTES.forEach(function (n) { ltm.save(n); });
        var hits = ltm.search(st.ltmQuery, 3);
        ui.clear(ltmResults);
        ltmResults.appendChild(h("p.k", "All notes stored (a stand-in for a vector DB)"));
        var allList = h("ul.tool-specs");
        SAMPLE_NOTES.forEach(function (n) {
          var hit = hits.indexOf(n) !== -1;
          allList.appendChild(h("li" + (hit ? ".on" : ""), n, hit ? h("span.chip", "matched") : null));
        });
        ltmResults.appendChild(allList);
        ltmResults.appendChild(h("p.summary-line", { role: "status" }, hits.length
          ? ("Matched on shared keywords, best overlap first: " + hits.length + " of " + SAMPLE_NOTES.length + " notes.")
          : "No shared keywords with any note."));
      }

      // ---- episodic memory ----
      var epiInput = h("input.textin", { type: "text", value: st.episodeQuery });
      epiInput.addEventListener("input", function () { st.episodeQuery = epiInput.value; renderEpi(); });
      var epiResults = h("div");

      function renderEpi() {
        var epi = new MEM.EpisodicMemory();
        SAMPLE_EPISODES.forEach(function (e) { epi.record(e.task, e.actions, e.outcome, e.lesson); });
        var recalled = epi.recall(st.episodeQuery, 3);
        var failures = epi.failures();
        ui.clear(epiResults);
        epiResults.appendChild(h("p.k", "Past episodes, newest and best-matching first"));
        var list = h("ol.chunk-list");
        SAMPLE_EPISODES.forEach(function (e, idx) {
          var matched = recalled.some(function (r) { return r.t === idx + 1; });
          list.appendChild(h("li.chunk" + (matched ? ".c0" : "") + (e.outcome === "failure" ? "" : ""), { style: { opacity: matched ? 1 : 0.4 } },
            h("p.hd", h("span", "Episode " + (idx + 1) + (e.outcome === "failure" ? " (failure)" : " (success)")), matched ? h("span.chip", "recalled") : null),
            h("p.txt", e.task + " \u2192 " + e.actions.join(", ") + (e.lesson ? ". Lesson: " + e.lesson : ""))));
        });
        epiResults.appendChild(list);
        epiResults.appendChild(h("p.summary-line", { role: "status" },
          failures.length + " of " + SAMPLE_EPISODES.length + " episodes ended in failure" + (failures.length ? ": " + failures.map(function (f) { return '"' + f.lesson + '"'; }).join(", ") : "") + "."));
      }

      // ---- semantic memory ----
      var semResults = h("div");
      function renderSem() {
        var sem = new MEM.SemanticMemory();
        SAMPLE_FACTS.forEach(function (f) { sem.set(f[0], f[1], f[2]); });
        var about = sem.about("user");
        ui.clear(semResults);
        semResults.appendChild(h("p.k", "Stable facts about \u201cuser\u201d (subject, relation) \u2192 value"));
        var dl = h("dl.state");
        Object.keys(about).forEach(function (rel) {
          dl.appendChild(h("div", h("dt", rel), h("dd", about[rel])));
        });
        semResults.appendChild(dl);
        semResults.appendChild(h("p.summary-line", { role: "status" }, "Unlike short-term memory, these facts never fall off the window, and unlike long-term notes, they are looked up by exact (subject, relation) key, not keyword search."));
      }

      var tabSeg = ui.seg({
        label: "Memory type", value: st.which,
        options: [["stm", "Short-term"], ["ltm", "Long-term"], ["epi", "Episodic"], ["sem", "Semantic"]],
        onchange: function (v) { st.which = v; paint(); }
      });
      var panels = {
        stm: h("div", h("p.help", "A sliding window of the last N messages. Move the slider and watch older messages fall off the front."), stmSlider, stmList),
        ltm: h("div", h("p.help", "A keyword-searchable note store. Type a question and see which notes share the most words with it."), h("div.control", h("label", "Your question"), ltmInput), ltmResults),
        epi: h("div", h("p.help", "A timestamped log of what the agent tried before, and how it went. Recall ranks by keyword overlap, then recency."), h("div.control", h("label", "What are you about to do?"), epiInput), epiResults),
        sem: h("div", h("p.help", "Facts that stay true across conversations, keyed by (subject, relation). Newer facts for the same key overwrite older ones."), semResults)
      };
      var panelHost = h("div");

      function paint() {
        ui.clear(panelHost);
        panelHost.appendChild(panels[st.which]);
      }

      el.appendChild(ui.honest("These four classes are the real logic from agent_memory.py, run live in your browser \u2014 no server, no real model. A real agent would use a vector database for long-term memory instead of keyword overlap.", "04-agentic-ai/code/agent_memory.py", ctx.repo));
      el.appendChild(h("div.lab-grid",
        h("div.controls", h("div.control", h("span.lbl", "Memory type"), tabSeg)),
        panelHost));
      renderStm(); renderLtm(); renderEpi(); renderSem(); paint();
    }
  };

  AIER.labs.memory.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    var pick = function (v) { return function () { var b = Array.prototype.find.call(el.querySelectorAll(".seg button"), function (x) { return x.textContent.toLowerCase().indexOf(v) !== -1; }); if (b) b.click(); }; };
    return [
      { el: q(".seg"), title: "Four kinds of memory", text: "Short-term is a sliding window, long-term is keyword search over saved notes, episodic is a log of past attempts, semantic is stable facts by key. Agents usually use several at once." },
      { el: q(".chunk-list"), before: pick("short"), title: "Short-term memory", text: "Move the slider: older messages fade out as they fall off the front of the window." },
      { el: q(".control"), before: pick("long"), title: "Long-term memory", text: "Type a question and see which saved notes share the most keywords with it \u2014 real vector databases compare meaning, not just words, but the idea is the same." }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
