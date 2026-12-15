/**
 * Lightweight SM-2-inspired spaced-repetition scheduler for revision of
 * wrong and bookmarked questions. Pure functions for deterministic testing.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes the next SRS schedule state.
 * @param {{ intervalDays?: number, easeFactor?: number, repetitions?: number } | null} prev
 * @param {0|1|2|3|4|5} quality - 0..2 = incorrect/forgot, 3 = hard, 4 = good, 5 = easy
 * @param {number} [nowMs]
 * @returns {{ intervalDays: number, easeFactor: number, repetitions: number, dueAt: number }}
 */
export function computeNextReview(prev, quality, nowMs = Date.now()) {
  let intervalDays = prev?.intervalDays ?? 0;
  let easeFactor = prev?.easeFactor ?? 2.5;
  let repetitions = prev?.repetitions ?? 0;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  }

  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;
  easeFactor = Number(easeFactor.toFixed(2));

  return {
    intervalDays,
    easeFactor,
    repetitions,
    dueAt: nowMs + intervalDays * DAY_MS,
  };
}

/**
 * Filters progress records to questions due for spaced-repetition review.
 * @param {Array<any>} progressList
 * @param {number} [nowMs]
 */
export function getDueRevisionIds(progressList, nowMs = Date.now()) {
  return progressList
    .filter((p) => {
      if (p.srs && p.srs.dueAt <= nowMs) return true;
      if (p.attempted && !p.correct && !p.srs) return true;
      return false;
    })
    .sort((a, b) => (a.srs?.dueAt || 0) - (b.srs?.dueAt || 0))
    .map((p) => p.questionId);
}
