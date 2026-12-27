/* Multi-agent orchestration lab: planner -> worker -> critic (reflection), a human approval gate,
   and guardrails (tool allowlist + max steps). Maths/logic: scripts/site/core/multiagent.js
   (a tested port of 04-agentic-ai/code/agent_multi.py). */
(function (root) {
  'use strict';
  var AIER = root.AIER, ui = AIER.ui, h = ui.h, icon = ui.icon, MA = AIER.multiagent;
  AIER.labs = AIER.labs || {};

  var GOALS = {
    agents: { title: 'Write about agents', goal: 'agents' },
    agents_email: { title: 'Write about agents and email it', goal: 'agents and email it' }
  };
  var LESSON_START = { '13-multi-agent-systems': 'agents_email' };

  var STATUS_TEXT = {
    done: 'Done: the critic is satisfied and nothing risky was blocked.',
    needs_work: 'Needs work: the critic still has problems after the revision budget ran out.',
    rejected: 'Rejected: a human denied an approval-gated step, so the pipeline stopped there.',
    blocked: 'Blocked: a guardrail fired (tool not on the allowlist, or too many steps).'
  };

  function riskyToolsOf(goal) {
    /* Which tool-steps this goal's plan will ask approval for, so the lab can offer one toggle
       per approval-gated step before running the pipeline (matches runPipeline's risky_tools). */
    return MA.planner(goal).filter(function (s) { return s.tool === 'send_email'; }).map(function (s) { return s.tool; });
  }

  AIER.labs.multiagent = {
    mount: function (el, ctx) {
      var st = {
        key: (ctx.lesson && LESSON_START[ctx.lesson.name]) || 'agents_email',
        decisions: [true],    // one slot per risky step in the current plan; toggled by the user
        maxSteps: 10,
        result: null
      };

      var seg = ui.seg({ label: 'Goal', options: Object.keys(GOALS).map(function (k) { return [k, GOALS[k].title]; }), value: st.key,
        onchange: function (v) { st.key = v; resetDecisions(); compute(); paint(); } });
      var capSl = ui.slider({ label: 'Guardrail: max_steps', min: 1, max: 10, step: 1, value: st.maxSteps,
        help: 'Every tool call counts as one step. Set this very low to see the guardrail block the run before it finishes.',
        oninput: function (v) { st.maxSteps = v; compute(); paint(); } });
      var approvals = h('div.approvals');
      var transcript = h('ol.transcript', { 'aria-label': 'Pipeline trace: plan, worker calls, critic feedback, approvals' });
      var side = h('div.agent-side');
      var summary = h('p.summary-line', { role: 'status' });

      function resetDecisions() {
        var risky = riskyToolsOf(GOALS[st.key].goal);
        st.decisions = risky.map(function () { return true; });
      }
      function compute() {
        st.result = MA.runPipeline(GOALS[st.key].goal, st.decisions,
          { allowedTools: ['write_text', 'add_example', 'send_email'], riskyTools: ['send_email'], maxSteps: st.maxSteps, maxRevisions: 2 });
      }

      function paintApprovals() {
        ui.clear(approvals);
        var risky = riskyToolsOf(GOALS[st.key].goal);
        if (!risky.length) { approvals.appendChild(h('p.help', 'This goal never calls a risky tool, so there is nothing to approve.')); return; }
        risky.forEach(function (tool, i) {
          var approved = !!st.decisions[i];
          var btn = h('button.btn.small' + (approved ? '.primary' : '.ghost'), { type: 'button' },
            icon(approved ? 'check' : 'close', 'sm'), 'Approve ' + tool + ': ' + (approved ? 'yes' : 'no'));
          btn.addEventListener('click', function () { st.decisions[i] = !st.decisions[i]; compute(); paint(); });
          approvals.appendChild(btn);
        });
      }

      function evClass(kind, status) {
        if (kind === 'plan') return 'li.ev.model';
        if (kind === 'critic') return 'li.ev.tool';
        if (kind === 'approved') return 'li.ev.approval.ok';
        if (kind === 'rejected') return 'li.ev.tool.denied';
        if (kind === 'guardrail') return 'li.ev.tool.error';
        if (kind === 'final') return status === 'done' ? 'li.ev.final' : status === 'needs_work' ? 'li.ev.approval' : 'li.ev.tool.error';
        return 'li.ev.tool';
      }
      function classifyLine(line) {
        if (line.indexOf('plan:') === 0) return 'plan';
        if (line.indexOf('critic:') === 0) return 'critic';
        if (line.indexOf('human approved') === 0) return 'approved';
        if (line.indexOf('human rejected') === 0) return 'rejected';
        if (line.indexOf('guardrail:') === 0) return 'guardrail';
        return 'tool';
      }
      function labelOf(kind) {
        return { plan: 'Planner', critic: 'Critic', approved: 'Human approval', rejected: 'Human approval',
                 guardrail: 'Guardrail', tool: 'Worker' }[kind];
      }
      function iconOf(kind) {
        return { plan: 'spark', critic: 'flask', approved: 'check', rejected: 'close', guardrail: 'close', tool: 'code' }[kind];
      }

      function paint() {
        var res = st.result;
        ui.clear(transcript);
        res.log.forEach(function (line) {
          var kind = classifyLine(line);
          transcript.appendChild(h(evClass(kind), h('span.who', icon(iconOf(kind), 'sm'), labelOf(kind)), h('p', line)));
        });
        var finalCls = evClass('final', res.status);
        transcript.appendChild(h(finalCls, h('span.who', icon(res.status === 'done' ? 'check' : 'close', 'sm'), 'Final status: ' + res.status),
          h('p', res.result || '(no draft produced)')));

        paintApprovals();

        ui.clear(side);
        side.appendChild(h('section.card.mini', h('h3', 'What is real vs simulated'),
          h('p', 'The worker, critic, guardrails and approval gate below run the real ' +
            'logic from agent_multi.py. The planner is rule-based (one write_text step, plus a ' +
            'send_email step only when the goal mentions "email") -- a real system would replace ' +
            'it with an LLM call that returns a JSON plan.')));
        side.appendChild(h('section.card.mini', h('h3', 'Tool allowlist'), h('ul.tool-specs',
          ['write_text', 'add_example', 'send_email'].map(function (t) {
            return h('li', h('code', t), h('span', t === 'send_email' ? 'risky: needs human approval' : 'always allowed'));
          }))));
        side.appendChild(h('section.card.mini', h('h3', 'Run state'), h('dl.state',
          h('div', h('dt', 'max_steps'), h('dd', String(st.maxSteps))),
          h('div', h('dt', 'Status'), h('dd', res.status)))));

        summary.textContent = STATUS_TEXT[res.status] || res.status;
      }

      el.appendChild(ui.honest('The planner is scripted (a fixed rule, not a real LLM call), so the plan it produces is always the same two shapes. The worker, critic reflection loop, human approval gate and guardrails (tool allowlist, max_steps) below are the real logic from agent_multi.py, run exactly as written.', '04-agentic-ai/code/agent_multi.py', ctx.repo));
      el.appendChild(h('div.lab-grid',
        h('div.controls', h('div.control', h('span.lbl', 'Goal'), seg), capSl,
          h('div.control', h('span.lbl', 'Approval gate'), approvals), summary),
        h('div.agent-main', transcript, side)));
      resetDecisions(); compute(); paint();
      return function () {};
    }
  };
  AIER.labs.multiagent.tour = function (el) {
    var q = function (s) { return function () { return el.querySelector(s); }; };
    return [
      { el: q('.seg'), title: 'Pick a goal', text: 'One goal never touches a risky tool; the other asks the pipeline to email the draft, which triggers the approval gate.' },
      { el: q('.approvals'), title: 'Approve or reject', text: 'Toggle the approval for the risky step and re-run instantly: approved finishes the pipeline, rejected stops it with status=rejected.' },
      { el: function () { return el.querySelectorAll('input[type=range]')[0].closest('.control'); }, title: 'The guardrail', text: 'Drag max_steps down to 1 or 2 and watch the run end with status=blocked before the plan can finish -- a runaway-loop guard.' },
      { el: q('.transcript'), title: 'The trace', text: 'Every line is real output from run_pipeline: the plan, the critic\u2019s complaints, each worker call, and the approval decision, in order.' }
    ];
  };
})(typeof self !== 'undefined' ? self : globalThis);
