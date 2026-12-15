/**
 * Data access API boundary for practice, questions, solutions, and test submission.
 * Default implementation reads same-origin /data/ JSON + evaluates client-side.
 * When `runtimeConfig.apiBaseUrl` and `featureFlags.serverScoring` are enabled,
 * calls remote Workers / Cloud Functions with zero UI changes.
 */
import { getRuntimeConfig } from '../config/runtime.js';
import { evaluateTest } from '../engine/evaluator.js';

const questionCache = new Map();
const solutionCache = new Map();
const examCache = new Map();
let taxonomyCache = null;
let manifestCache = null;

async function fetchSameOriginJson(url) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (HTTP ${res.status})`);
  }
  return res.json();
}

export async function fetchTaxonomy() {
  if (!taxonomyCache) {
    taxonomyCache = await fetchSameOriginJson('/data/taxonomy.json');
  }
  return taxonomyCache;
}

export async function fetchManifest() {
  if (!manifestCache) {
    manifestCache = await fetchSameOriginJson('/data/manifest.json');
  }
  return manifestCache;
}

export async function fetchExamConfig(examId) {
  if (!examCache.has(examId)) {
    examCache.set(examId, await fetchSameOriginJson(`/data/exams/${encodeURIComponent(examId)}.json`));
  }
  return examCache.get(examId);
}

export async function fetchChapterQuestions(subject, chapter) {
  const key = `${subject}/${chapter}`;
  if (!questionCache.has(key)) {
    const data = await fetchSameOriginJson(
      `/data/questions/${encodeURIComponent(subject)}/${encodeURIComponent(chapter)}.json`
    );
    questionCache.set(key, data.questions || []);
  }
  return questionCache.get(key);
}

/**
 * Lazy-fetches the solution bundle for a chapter only on reveal/submit (anti-peek).
 * @param {string} subject
 * @param {string} chapter
 * @param {string} questionId
 */
export async function getSolution(subject, chapter, questionId) {
  const cfg = getRuntimeConfig();
  if (cfg.apiBaseUrl && cfg.featureFlags.serverScoring) {
    const res = await fetch(
      `${cfg.apiBaseUrl}/api/solutions/${encodeURIComponent(questionId)}`,
      { credentials: 'include' }
    );
    if (!res.ok) throw new Error(`Solution request failed (${res.status})`);
    return res.json();
  }

  const key = `${subject}/${chapter}`;
  if (!solutionCache.has(key)) {
    const data = await fetchSameOriginJson(
      `/data/solutions/${encodeURIComponent(subject)}/${encodeURIComponent(chapter)}.json`
    );
    solutionCache.set(key, data.solutions || {});
  }
  return solutionCache.get(key)[questionId] || null;
}

/**
 * Fetches all solutions needed for evaluating a completed test.
 * @param {any[]} questions
 * @returns {Promise<Record<string, any>>}
 */
export async function fetchSolutionsForQuestions(questions) {
  const pairs = new Set(questions.map((q) => `${q.subject}/${q.chapter}`));
  const merged = {};
  for (const pair of pairs) {
    const [subject, chapter] = pair.split('/');
    if (!solutionCache.has(pair)) {
      const data = await fetchSameOriginJson(
        `/data/solutions/${encodeURIComponent(subject)}/${encodeURIComponent(chapter)}.json`
      );
      solutionCache.set(pair, data.solutions || {});
    }
    Object.assign(merged, solutionCache.get(pair));
  }
  return merged;
}

/**
 * Evaluates a completed test attempt either via future backend API or locally.
 * @param {{ attemptId: string, examId?: string, questions: any[], responses: Record<string, any> }} payload
 */
export async function submitTest(payload) {
  const cfg = getRuntimeConfig();
  if (cfg.apiBaseUrl && cfg.featureFlags.serverScoring) {
    const res = await fetch(`${cfg.apiBaseUrl}/api/submit-test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attemptId: payload.attemptId,
        examId: payload.examId,
        responses: payload.responses,
      }),
    });
    if (!res.ok) throw new Error(`Submit failed (${res.status})`);
    return res.json();
  }

  const examConfig = payload.examId ? await fetchExamConfig(payload.examId) : null;
  const solutionsById = await fetchSolutionsForQuestions(payload.questions);
  const evaluation = evaluateTest({
    questions: payload.questions,
    solutionsById,
    responses: payload.responses,
    examConfig,
  });

  return {
    evaluation,
    solutionsById,
  };
}
