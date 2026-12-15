/**
 * Test & Practice Session State Machine.
 * Supports: chapter practice, PYQ mode, timed test, full mock (section-wise),
 * custom test builder, wrong/bookmarked revision, SRS review, and daily challenge.
 * Auto-saves responses & timings to IndexedDB so interrupted tests resume cleanly.
 */
import { seededShuffle, isResponseAttempted } from './evaluator.js';
import {
  fetchChapterQuestions,
  fetchExamConfig,
  fetchManifest,
  getSolution,
  submitTest,
} from '../api/practice-api.js';
import {
  loadAllProgress,
  loadQuestionProgress,
  recordQuestionInteraction,
  saveTestAttempt,
} from '../api/progress-api.js';
import { getDueRevisionIds, computeNextReview } from './srs.js';
import { buildAttemptAnalytics } from './analytics.js';

/**
 * Builds a deterministic daily question slice seeded by today's YYYY-MM-DD date.
 * @param {any[]} allQuestions
 * @param {number} count
 */
export function selectDailyChallenge(allQuestions, count = 5) {
  const today = new Date().toISOString().split('T')[0];
  return seededShuffle(allQuestions, `daily-${today}`).slice(0, count);
}

/**
 * Loads questions for any of the supported practice/test modes.
 * @param {{
 *   mode: 'chapter'|'pyq'|'timed'|'mock'|'custom'|'revision'|'srs'|'daily',
 *   subject?: string,
 *   chapter?: string,
 *   examId?: string,
 *   chapters?: Array<{ subject: string, chapter: string }>,
 *   difficultyFilter?: number[],
 *   topicFilter?: string[],
 *   limit?: number,
 * }} opts
 */
export async function loadSessionQuestions(opts) {
  const manifest = await fetchManifest();
  let pool = [];

  if (opts.subject && opts.chapter) {
    pool = await fetchChapterQuestions(opts.subject, opts.chapter);
  } else if (Array.isArray(opts.chapters) && opts.chapters.length > 0) {
    const chunks = await Promise.all(
      opts.chapters.map((c) => fetchChapterQuestions(c.subject, c.chapter))
    );
    pool = chunks.flat();
  } else {
    const chunks = await Promise.all(
      (manifest.chapters || []).map((c) => fetchChapterQuestions(c.subject, c.chapter))
    );
    pool = chunks.flat();
  }

  // Filter published only
  let filtered = pool.filter((q) => q.status === 'published');

  if (opts.examId) {
    filtered = filtered.filter((q) => (q.exams || []).includes(opts.examId));
  }
  if (opts.mode === 'pyq') {
    const pyqs = filtered.filter((q) => q.source?.kind === 'pyq');
    if (pyqs.length > 0) filtered = pyqs;
  }
  if (Array.isArray(opts.difficultyFilter) && opts.difficultyFilter.length > 0) {
    const diffSet = new Set(opts.difficultyFilter);
    filtered = filtered.filter((q) => diffSet.has(q.difficulty));
  }
  if (Array.isArray(opts.topicFilter) && opts.topicFilter.length > 0) {
    const tSet = new Set(opts.topicFilter);
    filtered = filtered.filter((q) => (q.topics || []).some((t) => tSet.has(t)));
  }

  if (opts.mode === 'revision' || opts.mode === 'srs') {
    const progress = await loadAllProgress();
    const targetIds =
      opts.mode === 'srs'
        ? new Set(getDueRevisionIds(progress))
        : new Set(
            progress
              .filter((p) => p.bookmarked || (p.attempted && !p.correct))
              .map((p) => p.questionId)
          );
    filtered = filtered.filter((q) => targetIds.has(q.id));
  }

  if (opts.mode === 'daily') {
    filtered = selectDailyChallenge(filtered, opts.limit || 5);
  } else if (opts.limit && filtered.length > opts.limit) {
    filtered = seededShuffle(filtered, `${opts.mode}-${Date.now()}`).slice(0, opts.limit);
  }

  // Attach exam section IDs when running a full exam mock
  let examConfig = null;
  if (opts.examId) {
    try {
      examConfig = await fetchExamConfig(opts.examId);
      if (opts.mode === 'mock' && examConfig?.sections?.length) {
        filtered = filtered.map((q) => {
          const matchingSec = examConfig.sections.find(
            (s) => s.subject === q.subject && s.questionTypes.includes(q.type)
          );
          return matchingSec ? { ...q, sectionId: matchingSec.id } : q;
        });
      }
    } catch {
      // Optional exam config
    }
  }

  return { questions: filtered, examConfig };
}

/**
 * Creates or restores a practice/test session controller.
 */
export class TestSession {
  /**
   * @param {{
   *   attemptId?: string,
   *   scopeKey: string,
   *   mode: string,
   *   examId?: string | null,
   *   questions: any[],
   *   examConfig?: any,
   *   durationSec?: number,
   *   instantCheck?: boolean,
   *   existingAttempt?: any,
   * }} config
   */
  constructor(config) {
    const existing = config.existingAttempt;
    this.attemptId = existing?.attemptId || config.attemptId || `att-${Date.now()}`;
    this.scopeKey = config.scopeKey;
    this.mode = existing?.mode || config.mode;
    this.examId = existing?.examId ?? config.examId ?? null;
    this.examConfig = config.examConfig || null;
    this.instantCheck = config.instantCheck ?? (this.mode === 'chapter' || this.mode === 'pyq');
    this.shuffleSeed = existing?.shuffleSeed || this.attemptId;

    this.questions = config.questions;
    this.currentIndex = existing?.currentIndex || 0;
    this.responses = existing?.responses || {};
    this.marked = new Set(existing?.marked || []);
    this.visited = new Set(existing?.visited || [this.questions[0]?.id].filter(Boolean));
    this.timeSpentById = existing?.timeSpentById || {};
    this.revealedSolutions = {};
    this.durationSec =
      existing?.durationSec ??
      config.durationSec ??
      (this.mode === 'mock' && this.examConfig ? this.examConfig.durationMinutes * 60 : 0);
    this.remainingSec = existing?.remainingSec ?? this.durationSec;
    this.startedAt = existing?.startedAt || Date.now();
    this.submittedAt = existing?.submittedAt || null;
    this.evaluation = existing?.evaluation || null;
    this.analytics = existing?.analytics || null;
  }

  get currentQuestion() {
    return this.questions[this.currentIndex] || null;
  }

  /**
   * Returns stably shuffled options for a question based on this attempt's seed.
   * Note: True/False and Assertion-Reason options stay in canonical order.
   * @param {any} question
   * @param {'en'|'hi'} lang
   */
  getDisplayOptions(question, lang = 'en') {
    const localized = question.language?.[lang] || question.language?.en;
    const opts = localized?.options || [];
    if (opts.length <= 2 || question.type === 'assertion_reason' || question.type === 'true_false') {
      return opts;
    }
    return seededShuffle(opts, `${this.shuffleSeed}:${question.id}`);
  }

  getPaletteState(questionId) {
    if (this.marked.has(questionId)) return 'marked';
    if (isResponseAttempted(this.responses[questionId])) return 'answered';
    if (this.visited.has(questionId)) return 'unanswered';
    return 'not-visited';
  }

  async goTo(index) {
    if (index < 0 || index >= this.questions.length) return;
    this.currentIndex = index;
    const q = this.questions[index];
    if (q) this.visited.add(q.id);
    await this.persist();
  }

  async setResponse(questionId, value) {
    this.responses[questionId] = value;
    this.visited.add(questionId);
    await this.persist();
  }

  async clearResponse(questionId) {
    delete this.responses[questionId];
    await this.persist();
  }

  async toggleMark(questionId) {
    if (this.marked.has(questionId)) this.marked.delete(questionId);
    else this.marked.add(questionId);
    await this.persist();
  }

  recordTick(elapsedSec = 1) {
    const q = this.currentQuestion;
    if (q && !this.submittedAt) {
      this.timeSpentById[q.id] = (this.timeSpentById[q.id] || 0) + elapsedSec;
    }
    if (this.durationSec > 0 && !this.submittedAt) {
      this.remainingSec = Math.max(0, this.remainingSec - elapsedSec);
    }
  }

  async revealSolution(question) {
    if (!this.revealedSolutions[question.id]) {
      const sol = await getSolution(question.subject, question.chapter, question.id);
      this.revealedSolutions[question.id] = sol;
    }
    return this.revealedSolutions[question.id];
  }

  async persist() {
    return saveTestAttempt({
      attemptId: this.attemptId,
      scopeKey: this.scopeKey,
      mode: this.mode,
      examId: this.examId,
      shuffleSeed: this.shuffleSeed,
      questionIds: this.questions.map((q) => q.id),
      currentIndex: this.currentIndex,
      responses: this.responses,
      marked: Array.from(this.marked),
      visited: Array.from(this.visited),
      timeSpentById: this.timeSpentById,
      durationSec: this.durationSec,
      remainingSec: this.remainingSec,
      startedAt: this.startedAt,
      submittedAt: this.submittedAt,
      evaluation: this.evaluation,
      analytics: this.analytics,
    });
  }

  async submit() {
    if (this.submittedAt) {
      return { evaluation: this.evaluation, analytics: this.analytics };
    }

    const { evaluation, solutionsById } = await submitTest({
      attemptId: this.attemptId,
      examId: this.examId || undefined,
      questions: this.questions,
      responses: this.responses,
    });

    this.revealedSolutions = solutionsById;
    this.evaluation = evaluation;
    this.analytics = buildAttemptAnalytics(evaluation, this.timeSpentById);
    this.submittedAt = Date.now();

    // Update per-question progress & SRS intervals (preserving prior attempts & SRS state)
    for (const item of evaluation.perQuestion) {
      if (item.status === 'unattempted') continue;
      const prev = await loadQuestionProgress(item.questionId);
      const isRight = item.status === 'correct' || item.status === 'bonus';
      const quality = isRight ? 4 : item.status === 'partial' ? 3 : 1;
      await recordQuestionInteraction({
        questionId: item.questionId,
        subject: item.subject,
        chapter: item.chapter,
        attempted: true,
        correct: isRight,
        attemptsCount: (prev?.attemptsCount || 0) + 1,
        timeSpentSec: (prev?.timeSpentSec || 0) + (this.timeSpentById[item.questionId] || 0),
        srs: computeNextReview(prev?.srs || null, quality),
      });
    }

    await this.persist();
    return { evaluation: this.evaluation, analytics: this.analytics };
  }
}
