#!/usr/bin/env node
/* Runs the browser maths (scripts/site/core/*.js) under node for scripts/test_site_parity.py.
   stdin:  {"data": <site data>, "cases": [[op, args...], ...]}     stdout: [result, ...]
   Floats travel as JSON numbers (shortest round-trip form), so they arrive bit-for-bit. */
'use strict';
const path = require('path');
const fs = require('fs');
for (const f of ['py', 'sampling', 'attention', 'toyllm', 'rag', 'search', 'ragpipe', 'sims', 'tok', 'block', 'memory', 'graphrag', 'react_loop', 'multiagent', 'minigraph', 'loraexplorer', 'clipcontrastive', 'specdecoding', 'agentbudget', 'taskqueuesim', 'observability']) {
  const file = path.join(__dirname, 'core', f + '.js');
  if (fs.existsSync(file)) require(file);
}
const { py, sampling: S, attention: A, toyllm: T, rag: R, search: Q, ragpipe: RP, agent: AG, mcp: MC, reqsim: RS, tok: TK, block: BL, memory: MEM, graphrag: GR, react_loop: RC, multiagent: MA, minigraph: MG, loraexplorer: LE, clipcontrastive: CL, specdecoding: SD, agentbudget: AB, taskqueuesim: TQ, observability: OB } = globalThis.AIER;

const enc = v => (v === -Infinity ? '-inf' : v === Infinity ? 'inf' : Array.isArray(v) ? v.map(enc)
  : v instanceof Map ? Array.from(v.entries()).map(enc)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) : v);

function run(D, op, a) {
  const table = D && D.decoding ? D.decoding.NEXT : null;
  const stop = D && D.search ? D.search.STOP : null;
  switch (op) {
    // formatting and RNG
    case 'fixed': return py.fixed(a[0], a[1]);
    case 'repr': return py.repr(a[0]);
    case 'round': return py.round(a[0], a[1]);
    case 'sum': return py.sum(a[0]);
    case 'split': return py.split(a[0]);
    case 'strip': return py.strip(a[0]);
    case 'random': { const r = new py.Random(a[0]); return Array.from({ length: a[1] }, () => r.random()); }
    case 'choices': { const r = new py.Random(a[0]); return Array.from({ length: a[3] }, () => r.choice(a[1], a[2])); }
    // sampling_demo.py
    case 'softmax': return S.softmax(a[0], a[1]);
    case 'demo_top_p': return S.demoTopP(a[0], a[1], a[2]);
    // llm_decoding.py
    case 'top_k': return S.topK(a[0], a[1]);
    case 'top_p': return S.topP(a[0], a[1]);
    case 'apply_temperature': return S.applyTemperature(a[0], a[1]);
    case 'chain_logits': return S.filterChain(a[0].map((t, i) => [t, S.softmax(a[1], a[2])[i]]), a[3], a[4]);
    case 'chain_table': return S.filterChain(S.applyTemperature(S.nextProbs(table, a[0]), a[1]), a[2], a[3]);
    case 'greedy': return S.greedy(table, a[0], a[1]);
    case 'sample': return S.sample(table, { start: a[0], maxLen: a[1], k: a[2], p: a[3], temperature: a[4], rng: new py.Random(a[5]) });
    case 'beam': return S.beamSearch(table, a[0], a[1], a[2]);
    case 'logprob': return S.sequenceLogprob(table, a[0], a[1]);
    case 'count_kv': return S.countKv(a[0], a[1]);
    // llm_attention.py / llm_qkv.py
    case 'matmul': return A.matmul(a[0], a[1]);
    case 'sdpa': { const r = A.scaledDotProductAttention(a[0], a[1], a[2], a[3] ? A.causalMask(a[0].length) : null); return [r.output, r.weights]; }
    case 'mha': { const r = A.multiHeadAttention(a[0], a[1], a[2]); return [r.output, r.weights]; }
    case 'pos_enc': return A.sinusoidalPositionalEncoding(a[0], a[1]);
    case 'trace': return A.attentionWithTrace(a[0], a[1], a[2], a[3], a[4]);
    case 'param_count': return A.qkvParamCount(a[0], a[1], a[2]);
    // llm_e2e_walkthrough.py
    case 'toy_tokenize': return new T.ToyLLM(D.toyllm).tokenize(a[0]);
    case 'toy_forward': { const m = new T.ToyLLM(D.toyllm); return m.forward(m.toIds(m.tokenize(a[0]))); }
    case 'toy_generate': { const m = new T.ToyLLM(D.toyllm); const g = m.generate(a[0], a[1]); return [g.tokens, g.steps.map(s => [s.next_id, s.probs])]; }
    case 'toy_params': return new T.ToyLLM(D.toyllm).parameterCount();
    // rag_vector_math.py
    case 'dot': return R.dot(a[0], a[1]);
    case 'norm': return R.norm(a[0]);
    case 'normalize': return R.normalize(a[0]);
    case 'cosine': return R.cosineSimilarity(a[0], a[1]);
    case 'euclid': return R.euclideanDistance(a[0], a[1]);
    case 'rank': return R.rank(a[0], a[1], a[2]);
    // rag_chunkers.py
    case 'fixed_chunks': return R.fixedSizeChunks(a[0], a[1], a[2]);
    case 'recursive_chunks': return R.recursiveChunks(a[0], a[1]);
    case 'sliding_chunks': return R.slidingWindowChunks(a[0], a[1], a[2]);
    case 'sentences': return R.splitSentences(a[0]);
    case 'jaccard': return R.jaccard(a[0], a[1]);
    case 'semantic_chunks': return R.semanticChunks(a[0], a[1]);
    case 'parent_child': { const r = R.parentChildChunks(a[0], a[1], a[2]); return [r.parents, r.children]; }
    // rag_bm25.py
    case 'bm25_tokenize': return Q.makeTokenizer(stop)(a[0]);
    case 'bm25_search': return new Q.BM25(a[1], stop).search(a[0], a[2], a[3]);
    case 'bm25_idf': return new Q.BM25(a[1], stop).idf(a[0]);
    case 'dense': return Q.toyDenseScores(a[0], a[1], a[2]);
    case 'rrf': return Q.reciprocalRankFusion(a[0], a[1]);
    case 'hybrid': return Q.hybridSearch(a[0], a[1], stop, a[2], a[3], a[4]).ids;
    // rag_pipeline.py
    case 'pipe_run': { const r = RP.run(a[0], a[1], a[2], a[3], a[4], a[5]);
      return { terms: r.terms, chunks: r.index.items.map(i => [i.doc, i.text]), vocab: r.index.vocab, qv: r.queryVector,
               hits: r.hits, ranked: r.ranked, ids: r.contextIds, context: r.context, prompt: r.prompt, answer: r.answer,
               vecs: r.index.items.map(i => i.vector) }; }
    // agent_trace.py, mcp_mini_jsonrpc.py / mcp_session.py, prod_request_sim.py
    case 'calc': return AG.calculator(a[0]);
    case 'agent_trace': return AG.runTrace(a[0], a[1], a[2], a[3], a[4]);
    case 'mcp_replay': return MC.replay(a[0]).map(x => x.out);
    case 'traffic': return RS.makeTraffic(a[0], a[1], a[2]);
    case 'reqsim': return RS.simulate(a[0], a[1]);
    // rag_tokenizer.py
    case 'train_bpe': return TK.trainBpe(a[0], a[1]);
    case 'build_vocab': return TK.buildVocab(a[0]);
    case 'tokenize_word': return TK.tokenizeWord(a[0], a[1]);
    case 'tokenize': return TK.tokenize(a[0], a[1], a[2]).map(t => [t.token, t.id]);
    case 'trace_merges': return TK.traceMerges(a[0], a[1]).map(s => [s.merge, s.symbols]);
    // llm_block.py
    case 'layer_norm': return BL.layerNorm(a[0], a[1], a[2]);
    case 'rms_norm': return BL.rmsNorm(a[0], a[1]);
    case 'relu': return BL.relu(a[0]);
    case 'gelu': return BL.gelu(a[0]);
    case 'silu': return BL.silu(a[0]);
    case 'ffn': return BL.ffn(a[0], a[1], a[2]);
    case 'swiglu_ffn': return BL.swigluFfn(a[0], a[1], a[2], a[3]);
    case 'block_forward': return BL.blockForward(a[0], a[1], null, a[2]);
    case 'depth_experiment': return BL.depthExperiment(a[0], a[1], a[2], a[3]);
    case 'residual_gradient_factor': return BL.residualGradientFactor(a[0], a[1], a[2]);
    case 'param_counts_block': return BL.paramCounts(a[0], a[1], a[2]);
    // agent_memory.py (functional wrappers: build the object fresh, replay ops, return result)
    case 'stm_window': {
      const stm = new MEM.ShortTermMemory(a[0]);
      a[1].forEach(([role, content]) => stm.add(role, content));
      return stm.messages().map(m => [m.role, m.content]);
    }
    case 'ltm_search': {
      const ltm = new MEM.LongTermMemory();
      a[0].forEach(text => ltm.save(text));
      return ltm.search(a[1], a[2]);
    }
    case 'episodic_recall': {
      const epi = new MEM.EpisodicMemory();
      a[0].forEach(([task, actions, outcome, lesson]) => epi.record(task, actions, outcome, lesson));
      return epi.recall(a[1], a[2]).map(e => [e.t, e.task, e.actions, e.outcome, e.lesson]);
    }
    case 'episodic_failures': {
      const epi = new MEM.EpisodicMemory();
      a[0].forEach(([task, actions, outcome, lesson]) => epi.record(task, actions, outcome, lesson));
      return epi.failures().map(e => [e.t, e.task, e.actions, e.outcome, e.lesson]);
    }
    case 'semantic_about': {
      const sem = new MEM.SemanticMemory();
      a[0].forEach(([subj, rel, val]) => sem.set(subj, rel, val));
      return sem.about(a[1]);
    }
    case 'build_context_mem': {
      const stm = new MEM.ShortTermMemory(a[0]);
      a[1].forEach(([role, content]) => stm.add(role, content));
      const ltm = new MEM.LongTermMemory();
      a[2].forEach(text => ltm.save(text));
      const sem = new MEM.SemanticMemory();
      a[3].forEach(([subj, rel, val]) => sem.set(subj, rel, val));
      return MEM.buildContext(a[4], stm, ltm, sem, a[5]);
    }
    // adv_graph_rag.py
    case 'find_entities': return GR.findEntities(a[0], new GR.TripleStore(a[1]));
    case 'multi_hop': return GR.multiHop(new GR.TripleStore(a[0]), a[1], a[2]);
    case 'follow_path': return GR.followPath(new GR.TripleStore(a[0]), a[1], a[2]);
    case 'graph_context': return GR.graphContext(a[0], new GR.TripleStore(a[1]), a[2]);
    // agent_react.py
    case 'react_tool_specs': return RC.toolSpecs();
    case 'react_validate_args': return RC.validateArgs(a[0], a[1]);
    case 'react_dispatch': return RC.dispatch(a[0], a[1]);
    case 'react_parse': { var p = RC.parse(a[0]); return p.type === 'final' ? ['final', p.answer] : p.type === 'action' ? ['action', p.name, p.args] : ['error', p.message]; }
    case 'react_run': { var r = RC.runReact(a[0], a[1], a[2]); return [r.answer, r.trace]; }
    // agent_multi.py (functional: pass a fixed decisions list instead of a live approver callback)
    case 'multiagent_run': {
      var mr = MA.runPipeline(a[0], a[1], { allowedTools: a[2], riskyTools: a[3], maxSteps: a[4], maxRevisions: a[5] });
      return { status: mr.status, result: mr.result, log: mr.log };
    }
    // fw_mini_graph.py
    case 'minigraph_run': return MG.runGraph(a[0], a[1], a[2]);
    // ft_lora_params.py
    case 'lora_trainable': return LE.loraTrainable(a[0], a[1]);
    case 'lora_memory': {
      var total = LE.totalParams(), trainable = LE.loraTrainable(a[0], a[1]);
      return [LE.fullFtGb(total), LE.loraGb(total, trainable), LE.qloraGb(total, trainable)];
    }
    case 'lora_curves': {
      var cv = LE.simulateCurves(a[0], a[1]);
      return { train: cv[0], val: cv[1], best_epoch: LE.bestEpoch(cv[1]), early_stop_epoch: LE.earlyStopEpoch(cv[1], a[2]) };
    }
    // mm_clip_contrastive.py
    case 'clip_similarity': return CL.similarityMatrix(a[0], a[1]);
    case 'clip_info_nce': return CL.infoNce(CL.similarityMatrix(a[0], a[1]), a[2]);
    case 'clip_zero_shot': { var zs = CL.zeroShot(a[0], a[1]); return [zs.pred, zs.scores]; }
    case 'clip_make_pairs': { var mp = CL.makePairs(a[0], a[1], a[2], a[3]); return [mp.images, mp.texts]; }
    // fa_speculative.py
    case 'spec_expected': return SD.expectedTokensPerPass(a[0], a[1]);
    case 'spec_speedup': return SD.speedup(a[0], a[1], a[2]);
    case 'spec_best_k': return SD.bestK(a[0], a[1], a[2]);
    case 'spec_simulate': return SD.simulate(a[0], a[1], a[2], a[3]);
    // ae_budget.py
    case 'agent_budget_run': { const r = AB.runAgent(a[0], a[1], a[2], a[3]); return { stop_reason: r.stopReason, steps_done: r.stepsDone, trace: r.trace }; }
    // prod_task_queue_sim.py
    case 'taskqueue_sim_run': { const r = TQ.runScenario(a[0], a[1], a[2]); return { completed: r.completed, dead_letters: r.deadLetters, ticks: r.ticks }; }
    // prod_observability.py
    case 'obs_percentile': return OB.percentile(a[0], a[1]);
    case 'obs_summary': return OB.summary(a[0], a[1] || null);
    default: throw new Error('unknown op ' + op);
  }
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { input += c; });
process.stdin.on('end', () => {
  const { data, cases } = JSON.parse(input);
  const out = cases.map(([op, ...args]) => {
    try { return { ok: enc(run(data, op, args)) }; } catch (e) { return { err: e.constructor.name + ': ' + e.message }; }
  });
  process.stdout.write(JSON.stringify(out));
});
