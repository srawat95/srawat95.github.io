/**
 * Pure, deterministic evaluation & scoring engine for all 11 question types.
 * Driven entirely by exam config marking schemes (negative, partial, choose-N-of-M, bonus).
 * Zero DOM dependencies so it runs identically in browser and Vitest Node tests.
 */

/**
 * Mulberry32 deterministic PRNG for stable option shuffling per attempt seed.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a deterministically shuffled shallow copy of `items` for a given string/number seed.
 * @template T
 * @param {T[]} items
 * @param {string|number} seedInput
 * @returns {T[]}
 */
export function seededShuffle(items, seedInput) {
  const copy = [...items];
  let seed = 2166136261;
  const str = String(seedInput);
  for (let i = 0; i < str.length; i += 1) {
    seed ^= str.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const rng = createSeededRng(seed);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Normalizes a response value to check if a question was actually attempted.
 * @param {any} response
 * @returns {boolean}
 */
export function isResponseAttempted(response) {
  if (response === null || response === undefined) return false;
  if (Array.isArray(response)) return response.length > 0;
  return String(response).trim() !== '';
}

/**
 * Evaluates a single question response against its solution and marking scheme.
 * @param {any} question
 * @param {any} solution
 * @param {any} response - string | string[] | number | null
 * @param {any} scheme - { correct, incorrect, unattempted, partial? }
 * @returns {{ status: 'correct'|'partial'|'incorrect'|'unattempted'|'bonus', marks: number, maxMarks: number }}
 */
export function scoreQuestion(question, solution, response, scheme) {
  const maxMarks = Number(scheme?.correct ?? 4);
  const negativeMarks = Number(scheme?.incorrect ?? 0);
  const unattemptedMarks = Number(scheme?.unattempted ?? 0);

  // Dropped / Bonus PYQ awards full marks regardless of response
  if (question?.isBonus || solution?.answer?.isBonus) {
    return { status: 'bonus', marks: maxMarks, maxMarks };
  }

  if (!isResponseAttempted(response)) {
    return { status: 'unattempted', marks: unattemptedMarks, maxMarks };
  }

  const ans = solution?.answer || {};

  // 1. Numeric tolerance or range (integer, numerical, nat)
  if (typeof ans.value === 'number' || Array.isArray(ans.range)) {
    const parsed = Number(String(response).trim());
    if (!Number.isFinite(parsed)) {
      return { status: 'incorrect', marks: negativeMarks, maxMarks };
    }
    let isRight = false;
    if (Array.isArray(ans.range)) {
      isRight = parsed >= ans.range[0] && parsed <= ans.range[1];
    } else {
      isRight = Math.abs(parsed - ans.value) <= Number(ans.tolerance || 0) + 1e-9;
    }
    return {
      status: isRight ? 'correct' : 'incorrect',
      marks: isRight ? maxMarks : negativeMarks,
      maxMarks,
    };
  }

  // 2. Multi-correct / MSQ
  if (question.type === 'mcq_multi' || question.type === 'msq') {
    const expectedSet = new Set(ans.correct || []);
    const selected = Array.isArray(response) ? response : [String(response)];
    const uniqueSelected = [...new Set(selected.filter(Boolean))];

    if (uniqueSelected.length === 0) {
      return { status: 'unattempted', marks: unattemptedMarks, maxMarks };
    }

    const hasWrong = uniqueSelected.some((opt) => !expectedSet.has(opt));
    if (hasWrong) {
      return { status: 'incorrect', marks: negativeMarks, maxMarks };
    }

    if (uniqueSelected.length === expectedSet.size) {
      return { status: 'correct', marks: maxMarks, maxMarks };
    }

    // Partial marking (e.g. JEE Advanced +1 per correct option if no wrong options chosen)
    const partialCfg = scheme?.partial;
    if (partialCfg && partialCfg.mode === 'jee_adv_proportional') {
      const perOpt = Number(partialCfg.perCorrectOption ?? 1);
      // JEE Adv standard rule: +3 if 4 correct & 3 chosen; +2 if >=3 correct & 2 chosen; +1 if >=2 correct & 1 chosen
      const earned = Math.min(maxMarks, uniqueSelected.length * perOpt);
      return { status: 'partial', marks: earned, maxMarks };
    }
    if (partialCfg && partialCfg.mode === 'proportional') {
      const earned = Number(((uniqueSelected.length / expectedSet.size) * maxMarks).toFixed(2));
      return { status: 'partial', marks: earned, maxMarks };
    }

    // MSQ (e.g. GATE) gives 0 partial marks when incomplete
    return { status: 'incorrect', marks: negativeMarks, maxMarks };
  }

  // 3. Fill-in-the-blank (multiple accepted strings, optional case sensitivity)
  if (question.type === 'fill_blank') {
    const raw = String(response).trim();
    const caseSensitive = Boolean(ans.caseSensitive);
    const accepted = (ans.correct || []).map((s) => (caseSensitive ? s.trim() : s.trim().toLowerCase()));
    const normalized = caseSensitive ? raw : raw.toLowerCase();
    const isRight = accepted.includes(normalized);
    return {
      status: isRight ? 'correct' : 'incorrect',
      marks: isRight ? maxMarks : negativeMarks,
      maxMarks,
    };
  }

  // 4. Single-option types (mcq_single, assertion_reason, match, paragraph, true_false, integer string)
  const expected = Array.isArray(ans.correct) ? ans.correct : [];
  const chosen = Array.isArray(response) ? String(response[0] ?? '') : String(response);
  const isRight = expected.includes(chosen.trim());
  return {
    status: isRight ? 'correct' : 'incorrect',
    marks: isRight ? maxMarks : negativeMarks,
    maxMarks,
  };
}

/**
 * Evaluates a complete test session, enforcing section-wise choose-N-of-M attempt limits
 * (e.g. CSIR-NET Part B/C) from the exam config.
 * @param {{ questions: any[], solutionsById: Record<string, any>, responses: Record<string, any>, examConfig?: any }} input
 */
export function evaluateTest({ questions, solutionsById, responses, examConfig }) {
  const schemes = examConfig?.markingSchemes || {};
  const sectionsById = new Map((examConfig?.sections || []).map((s) => [s.id, s]));
  const sectionAttemptCounters = new Map();

  let totalScore = 0;
  let maxScore = 0;
  let correctCount = 0;
  let partialCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;
  let ignoredOverflowCount = 0;

  const perQuestion = [];

  for (const q of questions) {
    const sol = solutionsById[q.id];
    const schemeRef = q.marking?.ref;
    const baseScheme = schemes[schemeRef] || { correct: 4, incorrect: -1, unattempted: 0 };
    const effectiveScheme = q.marking?.override ? { ...baseScheme, ...q.marking.override } : baseScheme;

    const rawResponse = responses[q.id];
    const attempted = isResponseAttempted(rawResponse);

    // Enforce section maxAttempt (choose-N-of-M) when sectionId is attached to question
    let ignoredForSectionLimit = false;
    const section = q.sectionId ? sectionsById.get(q.sectionId) : null;
    if (section && attempted) {
      const countSoFar = sectionAttemptCounters.get(section.id) || 0;
      if (countSoFar >= section.maxAttempt) {
        ignoredForSectionLimit = true;
        ignoredOverflowCount += 1;
      } else {
        sectionAttemptCounters.set(section.id, countSoFar + 1);
      }
    }

    const result = ignoredForSectionLimit
      ? { status: 'unattempted', marks: 0, maxMarks: Number(effectiveScheme.correct ?? 4) }
      : scoreQuestion(q, sol, rawResponse, effectiveScheme);

    totalScore += result.marks;
    // If section has maxAttempt < questionCount, cap maxScore by section separately if desired
    maxScore += result.maxMarks;

    if (result.status === 'correct' || result.status === 'bonus') correctCount += 1;
    else if (result.status === 'partial') partialCount += 1;
    else if (result.status === 'incorrect') incorrectCount += 1;
    else unattemptedCount += 1;

    perQuestion.push({
      questionId: q.id,
      subject: q.subject,
      chapter: q.chapter,
      topics: q.topics || [],
      difficulty: q.difficulty,
      idealTimeSec: q.timeSeconds || 90,
      ...result,
      ignoredForSectionLimit,
    });
  }

  return {
    totalScore: Number(totalScore.toFixed(2)),
    maxScore: Number(maxScore.toFixed(2)),
    correctCount,
    partialCount,
    incorrectCount,
    unattemptedCount,
    ignoredOverflowCount,
    accuracyPct:
      correctCount + incorrectCount + partialCount > 0
        ? Number(
            (
              ((correctCount + partialCount * 0.5) /
                (correctCount + incorrectCount + partialCount)) *
              100
            ).toFixed(1)
          )
        : 0,
    perQuestion,
  };
}
