import { describe, it, expect } from 'vitest';
import { computeNextReview, getDueRevisionIds } from '../../src/js/engine/srs.js';
import { buildAttemptAnalytics } from '../../src/js/engine/analytics.js';
import { evaluateMathExpression } from '../../src/js/ui/virtual-calc.js';

describe('Spaced Repetition, Analytics & Virtual Calculator', () => {
  it('computes SM-2 intervals and resets on incorrect recall', () => {
    const now = 1_700_000_000_000;
    const r1 = computeNextReview(null, 4, now);
    expect(r1.intervalDays).toBe(1);
    expect(r1.repetitions).toBe(1);

    const r2 = computeNextReview(r1, 5, now);
    expect(r2.intervalDays).toBe(6);
    expect(r2.repetitions).toBe(2);

    const reset = computeNextReview(r2, 1, now);
    expect(reset.intervalDays).toBe(1);
    expect(reset.repetitions).toBe(0);
    expect(reset.easeFactor).toBeGreaterThanOrEqual(1.3);
  });

  it('returns due revision IDs for wrong or expired SRS questions', () => {
    const now = 10_000;
    const due = getDueRevisionIds(
      [
        { questionId: 'Q1', attempted: true, correct: false, srs: null },
        { questionId: 'Q2', attempted: true, correct: true, srs: { dueAt: 5_000 } },
        { questionId: 'Q3', attempted: true, correct: true, srs: { dueAt: 20_000 } },
      ],
      now
    );
    expect(due).toEqual(['Q1', 'Q2']);
  });

  it('builds topic breakdown and pacing insights', () => {
    const evalRes = {
      correctCount: 1,
      partialCount: 0,
      incorrectCount: 1,
      unattemptedCount: 0,
      ignoredOverflowCount: 0,
      perQuestion: [
        {
          questionId: 'Q1',
          topics: ['relative-motion'],
          status: 'correct',
          marks: 4,
          maxMarks: 4,
          idealTimeSec: 90,
        },
        {
          questionId: 'Q2',
          topics: ['projectile-motion'],
          status: 'incorrect',
          marks: -1,
          maxMarks: 4,
          idealTimeSec: 100,
        },
      ],
    };

    const analytics = buildAttemptAnalytics(evalRes, { Q1: 60, Q2: 20 });
    expect(analytics.totalTimeSec).toBe(80);
    expect(analytics.strengths.map((t) => t.topic)).toContain('relative-motion');
    expect(analytics.weaknesses.map((t) => t.topic)).toContain('projectile-motion');
    expect(analytics.insights.some((msg) => msg.includes('under 35% of ideal time'))).toBe(true);
  });

  it('evaluates expressions safely in GATE virtual calculator without eval()', () => {
    expect(evaluateMathExpression('2 + 3 * 4')).toBe(14);
    expect(evaluateMathExpression('sqrt(25) + 2^3')).toBe(13);
    expect(evaluateMathExpression('log(100)')).toBe(2);
    expect(() => evaluateMathExpression('1 / 0')).toThrow('Division by zero');
  });
});
