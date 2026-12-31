/* AI On-Call: the incidents. Vanilla JS, no dependencies; loaded by the page and by the tests under node.
   An incident is a small deterministic simulation: the same config always gives the same numbers, so scores are fair
   and can be re-checked. Nothing here calls a model. The numbers are teaching values, like the labs.
   To add an incident, add one object to INCIDENTS with the same fields; the page and the tests pick it up. */
(function (root) {
  'use strict';
  function span(cls, t) { return '<span class="' + cls + '">' + t + '</span>'; }
  var ok = function (t) { return span('ok', t); }, bad = function (t) { return span('bad', t); }, warn = function (t) { return span('warn', t); }, dim = function (t) { return span('dim', t); }, h = function (t) { return span('h', t); }, key = function (t) { return span('key', t); };
  function quote(t) { return '<span class="quote">' + t + '</span>'; }

  var INCIDENTS = [
    // ------------------------------------------------------------------ 0. training drill (guided)
    {
      id: 'drill', code: 'DRILL-01', sev: 4, bot: 'docs-bot', xp: 60, par: { three: 6, two: 9 }, frugal: null,
      title: 'Training drill: the bot makes up numbers',
      story: 'A practice incident. The documentation bot finds the right page and still answers with numbers that are not in it. Follow the coach: it shows you every command once.',
      stages: ['Embed', 'Retrieve', 'Prompt', 'Generate'],
      keys: { temperature: [0.2, 0.5, 0.9] }, prod: { temperature: 0.9 },
      metrics: [{ k: 'acc', label: 'Answer accuracy', fmt: 'pct', target: 90, dir: 'min', max: 100, note: 'at least 90% on the 20-question check' },
        { k: 'lat', label: 'Response time (p95)', fmt: 'sec', target: 2, dir: 'max', max: 4, note: 'at most 2.0 s' }, { k: 'cost', label: 'Cost per 1,000 requests', fmt: 'usd', target: 2, dir: 'max', max: 4, note: 'at most $2.00' }],
      evaluate: function (c) { var made = c.temperature <= 0.2 ? 8 : c.temperature === 0.5 ? 5 : 0; return { acc: Math.round((12 + made) / 20 * 100), lat: 0.9, cost: 0.4, groups: [{ label: 'invented numbers', fixed: made, total: 8, ok: made >= 8 }], regress: 0 }; },
      logs: { head: 'Failed requests, last hour ' + dim('(8 of 20 checks failing)'), rows: [['101', 'What is the return window?', 'You have 45 days to return items.']], foot: 'All 8 failures look like this one. Follow it through the pipeline: trace 101' },
      traces: { 101: { q: 'What is the return window?', stage: 'Generate', body: function (c) { var hi = c.temperature > 0.5, mid = c.temperature === 0.5; return [
        h('2 retrieve') + '   #1 score 0.83  returns.md  ' + ok('the right chunk'), quote('Items can be returned within 30 days of delivery.'),
        h('4 generate') + '   temperature=' + c.temperature + '  → ' + (hi ? bad('“You have 45 days to return items.”') : ok('“You have 30 days to return items.”')),
        hi ? bad('WRONG') + '  expected “30 days”\n' + dim('Observation: retrieval was perfect. The context said 30 and the model still wrote 45. High temperature makes it improvise.') : ok('CORRECT') + (mid ? '  ' + dim('(this one passes, but 3 of 8 similar questions still drift at 0.5)') : '')]; } } },
      hints: ['The retrieved chunk is right, so the fault is at the generate stage. Look at the temperature.', 'Run ' + key('set temperature 0.2') + ', then ' + key('replay') + ', then ' + key('deploy') + '.'],
      postmortem: function () { return [['High temperature invents facts.', 'The right chunk was retrieved and the model still changed the number. For answers that must match a source, keep temperature low.'],
        ['You used the whole loop.', 'logs shows what is failing, trace shows where, set stages a fix, replay tests it, deploy ships it. Every incident works this way.']]; },
      // The coach: one instruction at a time. `expect` is what the next command must start with.
      tutorial: [
        { expect: 'logs', say: '<b>You have been paged.</b> First find out what is failing. Press “Show what fails”.' },
        { expect: 'trace 101', say: '<b>One request failed 8 times over.</b> A trace follows a single request from the customer to the answer, so you can see where it went wrong. Press “Follow request 101”.' },
        { expect: 'set temperature 0.2', say: '<b>The model invented the number.</b> The search found the right text, 30 days, but the model wrote 45. Temperature decides how freely a model picks its words. Facts need little freedom, so set it to 0.2.' },
        { expect: 'replay', say: '<b>Nothing is live yet.</b> Customers still get the old answers. First test your change on saved questions. Press “Test the change”.' },
        { expect: 'deploy', say: '<b>Every value is green.</b> Now customers can have it. Press “Put it live”. In real incidents, fewer moves and lower cost give more stars.' }
      ]
    },

    // ------------------------------------------------------------------ 1. RAG: three causes
    {
      id: 'rag', code: 'INC-2047', sev: 2, bot: 'support-bot', xp: 150, par: { three: 10, two: 15 }, frugal: 0.6,
      title: 'The support bot is giving wrong answers',
      story: 'Customers report wrong refund times, “product not found” for items in stock, and a return window that does not exist. It started after last night’s re-index.',
      stages: ['Embed', 'Retrieve', 'Prompt', 'Generate'],
      keys: { chunk_size: [200, 400, 800, 1200], overlap: [0, 50, 100], top_k: [1, 2, 3, 5, 7, 10], rerank: ['off', 'on'], hybrid: ['off', 'on'], temperature: [0.2, 0.3, 0.5, 0.7, 0.9] },
      prod: { chunk_size: 1200, overlap: 0, top_k: 1, rerank: 'off', hybrid: 'off', temperature: 0.9 },
      metrics: [{ k: 'acc', label: 'Answer accuracy', fmt: 'pct', target: 90, dir: 'min', max: 100, note: 'at least 90% on the 60-question check' },
        { k: 'lat', label: 'Response time (p95)', fmt: 'sec', target: 2, dir: 'max', max: 4, note: 'at most 2.0 s' }, { k: 'cost', label: 'Cost per 1,000 requests', fmt: 'usd', target: 2, dir: 'max', max: 4, note: 'at most $2.00' }],
      evaluate: function (c) {
        var mix = { 200: 11, 400: 12, 800: 6, 1200: 0 }[c.chunk_size]; if (c.chunk_size <= 400 && c.overlap === 0) mix -= 2; if (c.rerank === 'on' && mix < 12 && c.chunk_size <= 800) mix += 1;
        var sku = c.hybrid === 'on' ? 9 : (c.top_k >= 7 ? 7 : 0), made = c.temperature <= 0.3 ? 8 : c.temperature === 0.5 ? 5 : c.temperature === 0.7 ? 2 : 0;
        var other = 31; if (c.top_k >= 7 && c.chunk_size >= 800 && c.rerank === 'off') other -= 4;
        var ctx = c.chunk_size * c.top_k;
        return { acc: Math.round((mix + sku + made + other) / 60 * 100), lat: +(0.7 + ctx / 1000 * 0.25 + (c.rerank === 'on' ? 0.6 : 0) + (c.hybrid === 'on' ? 0.15 : 0)).toFixed(2),
          cost: +(0.3 + ctx / 1000 * 0.6 + (c.rerank === 'on' ? 0.5 : 0) + (c.hybrid === 'on' ? 0.05 : 0)).toFixed(2),
          groups: [{ label: 'wrong-policy answers', fixed: mix, total: 12, ok: mix >= 11 }, { label: 'product-code lookups', fixed: sku, total: 9, ok: sku >= 7 }, { label: 'invented numbers', fixed: made, total: 8, ok: made >= 5 }],
          regress: 31 - other, regressNote: 'too much context: the right chunk is buried' };
      },
      logs: { head: 'Failed requests, last hour ' + dim('(29 of 60 checks failing)'), rows: [['4812', 'How long do refunds take?', 'Refunds take 90 days.'], ['4815', 'Is SKU-4471 in stock?', 'I could not find that product.'], ['4819', 'What is the return window?', 'You have 45 days to return items.']],
        foot: '12 failures look like 4812, 9 like 4815, 8 like 4819. Trace one of each: trace 4812' },
      traces: {
        4812: { q: 'How long do refunds take?', stage: 'Retrieve', body: function (c) { var big = c.chunk_size >= 800; return [
          h('2 retrieve') + '   top_k=' + c.top_k + '  ' + (c.hybrid === 'on' ? 'hybrid' : 'dense'),
          '     #1 score 0.71  policy.md  ' + (big ? warn : ok)(c.chunk_size.toLocaleString() + ' tokens in one chunk'),
          quote(big ? '…Refunds are issued within 5–7 business days. … Warranty claims are accepted for 90 days. … Business accounts are invoiced monthly…' : 'Refunds are issued within 5–7 business days of receiving the item.'),
          h('4 generate') + '   → ' + (big ? bad('“Refunds take 90 days.”') : ok('“Refunds take 5–7 business days.”')),
          big ? bad('WRONG') + '  expected “5–7 business days”\n' + dim('Observation: one retrieved chunk covers three different policies. The model picked a number from the wrong one.') : ok('CORRECT')]; } },
        4815: { q: 'Is SKU-4471 in stock?', stage: 'Retrieve', body: function (c) { var found = c.hybrid === 'on' || c.top_k >= 7; return [
          h('2 retrieve') + '   top_k=' + c.top_k + '  ' + (c.hybrid === 'on' ? 'hybrid (meaning + exact words)' : 'dense (meaning only)'),
          c.hybrid === 'on' ? '     #1 score 0.93  catalog.md  ' + ok('exact match on “SKU-4471”') : '     #1 score 0.42  stock-policy.md  “We restock popular items weekly…”\n     ' + warn('#7 score 0.19  catalog.md  “SKU-4471 · 38 in stock”') + '  ' + dim(c.top_k >= 7 ? '(inside top_k)' : '(outside top_k=' + c.top_k + ', never reached the model)'),
          h('4 generate') + '   → ' + (found ? ok('“Yes, SKU-4471 is in stock (38 left).”') : bad('“I could not find that product.”')),
          found ? ok('CORRECT') : bad('WRONG') + '  expected “in stock, 38 left”\n' + dim('Observation: the right chunk exists and contains the exact code, but meaning-based search ranks it 7th. Product codes carry no meaning to an embedding.')]; } },
        4819: { q: 'What is the return window?', stage: 'Generate', body: function (c) { var hi = c.temperature > 0.5, mid = c.temperature === 0.5; return [
          h('2 retrieve') + '   #1 score 0.83  returns.md  ' + ok('the right chunk'), quote('Items can be returned within 30 days of delivery.'),
          h('4 generate') + '   temperature=' + c.temperature + '  → ' + (hi ? bad('“You have 45 days to return items.”') : ok('“You have 30 days to return items.”')),
          hi ? bad('WRONG') + '  expected “30 days”\n' + dim('Observation: retrieval was perfect. The context said 30 and the model still wrote 45. High temperature makes it improvise.') : ok('CORRECT') + (mid ? '  ' + dim('(this one passes, but 3 of 8 similar questions still drift at 0.5)') : '')]; } }
      },
      hints: ['Start with ' + key('logs') + ', then ' + key('trace') + ' each failing request. The three failures have three different causes.',
        'Cause 1 is at the retrieve stage: the chunks are far too big. Cause 2 is also retrieval: product codes need exact-word search. Cause 3 is at the generate stage.',
        'Try: ' + key('set chunk_size 400') + ', ' + key('set overlap 50') + ', ' + key('set hybrid on') + ', ' + key('set temperature 0.2') + ', then ' + key('replay') + ' and ' + key('deploy') + '.'],
      postmortem: function (c) { return [['Chunks were too big.', 'One 1,200-token chunk mixed three policies, so the model quoted the wrong one. Smaller chunks with overlap keep one idea per chunk.'],
        ['Meaning search cannot find product codes.', '“SKU-4471” has no meaning to an embedding. Hybrid search adds exact-word matching' + (c.hybrid === 'on' ? '.' : '. You solved it another way, by raising top_k, which costs more per request.')],
        ['High temperature invents facts.', 'The right chunk was retrieved and the model still changed the number. Low temperature keeps answers tied to the context.']]; }
    },

    // ------------------------------------------------------------------ 2. agent: loop, retry storm, context bloat
    {
      id: 'agent', code: 'INC-2051', sev: 1, bot: 'research-agent', xp: 200, par: { three: 9, two: 14 }, frugal: 0.45,
      title: 'The research agent burned the budget overnight',
      story: 'Finance flagged the bill. The shopping research agent now costs almost $10 per task instead of 40 cents, takes ten minutes, and still fails more than a quarter of its tasks.',
      stages: ['Plan', 'Call tool', 'Observe', 'Answer'],
      keys: { max_steps: [5, 10, 25, 50], stop_rule: ['none', 'answer_found'], tool_retry: [0, 1, 3, 5], memory: ['full', 'summary', 'window'], search_cache: ['off', 'on'] },
      prod: { max_steps: 50, stop_rule: 'none', tool_retry: 5, memory: 'full', search_cache: 'off' },
      metrics: [{ k: 'acc', label: 'Tasks completed correctly', fmt: 'pct', target: 85, dir: 'min', max: 100, note: 'at least 85% of the 40 saved tasks' },
        { k: 'lat', label: 'Time per task (p95)', fmt: 'sec0', target: 70, dir: 'max', max: 700, note: 'at most 70 s' }, { k: 'cost', label: 'Cost per task', fmt: 'usd', target: 0.5, dir: 'max', max: 10, note: 'at most $0.50' }],
      steps: function (c) { return Math.min(c.max_steps, c.stop_rule === 'answer_found' ? 9 : 38); },
      evaluate: function (c) {
        var steps = this.steps(c), acc = 95; if (steps < 9) acc -= 18; if (c.memory === 'window') acc -= 12; if (c.memory === 'full' && steps > 20) acc -= 24; acc -= { 0: 15, 1: 3, 3: 0, 5: 0 }[c.tool_retry];
        var llm = c.memory === 'full' ? 0.006 * steps * steps : c.memory === 'summary' ? 0.04 * steps : 0.032 * steps, tools = steps * 0.01 * (1 + c.tool_retry * 0.35) * (c.search_cache === 'on' ? 0.5 : 1);
        return { acc: acc, lat: +(steps * 4 * (1 + c.tool_retry * 0.6)).toFixed(1), cost: +(llm + tools).toFixed(2),
          groups: [{ label: 'runaway loops', fixed: steps <= 10 ? 14 : 0, total: 14, ok: steps <= 10 }, { label: 'retry storms', fixed: c.tool_retry <= 1 ? 11 : c.tool_retry === 3 ? 4 : 0, total: 11, ok: c.tool_retry <= 1 },
            { label: 'prompts that keep growing', fixed: c.memory === 'full' ? 0 : 9, total: 9, ok: c.memory !== 'full' }],
          regress: (steps < 9 ? 7 : 0) + (c.memory === 'window' ? 5 : 0) + (c.tool_retry === 0 ? 6 : 0),
          regressNote: [steps < 9 ? 'cut off before the answer' : '', c.memory === 'window' ? 'the agent forgot early findings' : '', c.tool_retry === 0 ? 'one timeout now fails the task' : ''].filter(Boolean).join('; ') };
      },
      logs: { head: 'Worst tasks, last night ' + dim('(34 of 40 over budget, 12 failed)'), rows: [['7301', 'Compare three laptops under $900', 'ran 38 steps, $9.42, no better answer after step 6'], ['7307', 'What does the Aero 14 cost today?', 'took 9 min 50 s for one price'], ['7312', 'Summarise the reviews of all three', 'prompt grew to 46,000 tokens, then was cut off']],
        foot: '14 tasks look like 7301, 11 like 7307, 9 like 7312. Trace one of each: trace 7301' },
      traces: {
        7301: { q: 'Compare three laptops under $900', stage: 'Plan', body: function (c) { var s = Math.min(c.max_steps, c.stop_rule === 'answer_found' ? 9 : 38), stop = c.stop_rule === 'answer_found'; return [
          h('plan') + '       max_steps=' + c.max_steps + '  stop_rule=' + c.stop_rule,
          '  step 4   search("laptops under $900")', '  step 6   ' + ok('all three prices are now in the notes'),
          stop ? '  step 9   ' + ok('answer_found → stop') : s > 9 ? '  step 9   search("laptops under $900")   ' + warn('same query as step 4') + '\n  step 14  search("laptops under $900")   ' + warn('same query again') + '\n  …\n  step ' + s + '  ' + bad(s >= 38 ? 'still searching when the budget alarm fired' : 'stopped only because max_steps=' + c.max_steps + ' was reached') : '  step ' + s + '   ' + (s < 9 ? bad('cut off by max_steps=' + c.max_steps + ' before writing the answer') : ok('finished at the step limit')),
          stop || s <= 10 ? (s < 9 ? bad('FAILED') + '  ' + dim('the limit is lower than the 9 steps this task needs') : ok('DONE in ' + s + ' steps')) : bad('WASTED ' + (s - 9) + ' STEPS') + '\n' + dim('Observation: the agent had its answer at step 6 and kept going. Nothing tells it that it is finished.')]; } },
        7307: { q: 'What does the Aero 14 cost today?', stage: 'Call tool', body: function (c) { var r = c.tool_retry; return [
          h('call tool') + '  pricing_api  tool_retry=' + r,
          r === 0 ? '  attempt 1  ' + bad('timeout 8.0 s') + '   ' + dim('no retry allowed') : '  attempt 1  ' + warn('timeout 8.0 s') + '\n  attempt 2  ' + (r >= 3 ? warn('timeout 8.0 s') + '\n  attempt 3  ' + warn('timeout 8.0 s') + (r >= 5 ? '\n  attempt 4  ' + warn('timeout 8.0 s') + '\n  attempt 5  ' + warn('timeout 8.0 s') + '\n  attempt 6  ' + ok('200 OK') : '\n  attempt 4  ' + ok('200 OK')) : ok('200 OK   (the API was only briefly busy)')),
          r === 0 ? bad('FAILED') + '  ' + dim('one timeout and the task gives up. The API recovers on the second try.') : r <= 1 ? ok('DONE') + '  ' + dim('one retry is enough for a brief hiccup') : bad('SLOW') + '  ' + dim('Observation: every retry fires at once with no pause, so they all hit the same busy moment. This happens at every step, and each attempt is paid for.')]; } },
        7312: { q: 'Summarise the reviews of all three', stage: 'Plan', body: function (c) { var m = c.memory; return [
          h('plan') + '       memory=' + m,
          m === 'full' ? '  step 1   prompt  1,200 tokens\n  step 5   prompt  9,400 tokens\n  step 9   prompt ' + warn('21,000 tokens') + '\n  step 20  prompt ' + bad('46,000 tokens') + '   ' + dim('the whole history is re-sent every step') : m === 'summary' ? '  step 1   prompt  1,200 tokens\n  step 5   prompt  2,300 tokens\n  step 9   prompt  ' + ok('2,400 tokens') + '   ' + dim('older steps are kept as a short summary') : '  step 1   prompt  1,200 tokens\n  step 5   prompt  1,800 tokens\n  step 9   prompt  ' + ok('1,800 tokens') + '   ' + dim('only the last 3 steps are kept'),
          m === 'window' ? bad('WRONG') + '  ' + dim('the price found at step 2 had scrolled out of the window, so the summary left one laptop out') : m === 'summary' ? ok('DONE') : bad('COST') + '  ' + dim('Observation: the prompt grows with every step, so cost grows with the square of the number of steps.')]; } }
      },
      hints: ['Three different things are wasting money. ' + key('logs') + ' shows one example of each. Trace all three before you change anything.',
        'The agent never stops by itself, retries a busy API five times at every step, and re-sends its whole history each time it thinks.',
        'Try: ' + key('set stop_rule answer_found') + ', ' + key('set tool_retry 1') + ', ' + key('set memory summary') + ', then ' + key('replay') + ' and ' + key('deploy') + '.'],
      postmortem: function (c) { return [['An agent needs a way to stop.', c.stop_rule === 'answer_found' ? 'It had the answer at step 6 and kept searching. A stop rule ends the loop when the goal is met.' : 'It had the answer at step 6 and kept searching. You capped the steps, which works, but a stop rule ends the loop as soon as the goal is met.'],
        ['Retries multiply everything.', 'Five instant retries at every step turned a brief API hiccup into ten minutes. One retry, ideally after a short pause, is enough.'],
        ['Full history makes cost grow with the square of the steps.', 'Re-sending everything each step is the most expensive memory there is. A running summary keeps the facts and a small prompt; a short window is cheaper still but forgets.']]; }
    }
  ];

  var api = {
    incidents: INCIDENTS,
    byId: function (id) { for (var i = 0; i < INCIDENTS.length; i++) if (INCIDENTS[i].id === id) return INCIDENTS[i]; return null; },
    green: function (inc, m) { return inc.metrics.every(function (x) { return x.dir === 'min' ? m[x.k] >= x.target : m[x.k] <= x.target; }); },
    stars: function (inc, commands) { return commands <= inc.par.three ? 3 : commands <= inc.par.two ? 2 : 1; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AIER_PLAY = api;
})(typeof self !== 'undefined' ? self : globalThis);
