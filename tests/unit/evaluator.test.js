import { describe, it, expect } from 'vitest';
import {
  scoreQuestion,
  evaluateTest,
  seededShuffle,
} from '../../src/js/engine/evaluator.js';

describe('Evaluator & Scoring Engine', () => {
  it('scores mcq_single, assertion_reason, match, paragraph, and true_false', () => {
    const scheme = { correct: 4, incorrect: -1, unattempted: 0 };
    for (const type of ['mcq_single', 'assertion_reason', 'match', 'paragraph', 'true_false']) {
      const q = { id: 'T-01', type };
      const sol = { answer: { correct: ['B'] } };
      expect(scoreQuestion(q, sol, 'B', scheme)).toEqual({ status: 'correct', marks: 4, maxMarks: 4 });
      expect(scoreQuestion(q, sol, 'A', scheme)).toEqual({ status: 'incorrect', marks: -1, maxMarks: 4 });
      expect(scoreQuestion(q, sol, null, scheme)).toEqual({ status: 'unattempted', marks: 0, maxMarks: 4 });
    }
  });

  it('applies JEE Advanced partial marking for mcq_multi', () => {
    const scheme = {
      correct: 4,
      incorrect: -2,
      unattempted: 0,
      partial: { mode: 'jee_adv_proportional', perCorrectOption: 1, zeroIfAnyWrong: true },
    };
    const q = { id: 'T-02', type: 'mcq_multi' };
    const sol = { answer: { correct: ['A', 'C', 'D'] } };

    expect(scoreQuestion(q, sol, ['A', 'C', 'D'], scheme)).toEqual({ status: 'correct', marks: 4, maxMarks: 4 });
    expect(scoreQuestion(q, sol, ['A', 'C'], scheme)).toEqual({ status: 'partial', marks: 2, maxMarks: 4 });
    expect(scoreQuestion(q, sol, ['A', 'B'], scheme)).toEqual({ status: 'incorrect', marks: -2, maxMarks: 4 });
    expect(scoreQuestion(q, sol, [], scheme)).toEqual({ status: 'unattempted', marks: 0, maxMarks: 4 });
  });

  it('requires exact match for GATE MSQ (no partial marks)', () => {
    const scheme = { correct: 2, incorrect: 0, unattempted: 0, partial: { mode: 'none' } };
    const q = { id: 'T-03', type: 'msq' };
    const sol = { answer: { correct: ['A', 'C'] } };

    expect(scoreQuestion(q, sol, ['C', 'A'], scheme)).toEqual({ status: 'correct', marks: 2, maxMarks: 2 });
    expect(scoreQuestion(q, sol, ['A'], scheme)).toEqual({ status: 'incorrect', marks: 0, maxMarks: 2 });
  });

  it('scores integer, numerical tolerance, nat range, and fill_blank', () => {
    const scheme = { correct: 4, incorrect: -1, unattempted: 0 };

    expect(
      scoreQuestion({ id: 'N1', type: 'numerical' }, { answer: { value: 49.52, tolerance: 0.05 } }, '49.55', scheme)
    ).toEqual({ status: 'correct', marks: 4, maxMarks: 4 });

    expect(
      scoreQuestion({ id: 'N2', type: 'nat' }, { answer: { range: [11.9, 12.1] } }, '12', scheme)
    ).toEqual({ status: 'correct', marks: 4, maxMarks: 4 });

    expect(
      scoreQuestion(
        { id: 'F1', type: 'fill_blank' },
        { answer: { correct: ['2.5', '5/2'], caseSensitive: false } },
        ' 5/2 ',
        scheme
      )
    ).toEqual({ status: 'correct', marks: 4, maxMarks: 4 });
  });

  it('awards full marks for dropped/bonus questions', () => {
    const scheme = { correct: 4, incorrect: -1, unattempted: 0 };
    const res = scoreQuestion(
      { id: 'B1', type: 'mcq_single', isBonus: true },
      { answer: { correct: ['A'] } },
      null,
      scheme
    );
    expect(res).toEqual({ status: 'bonus', marks: 4, maxMarks: 4 });
  });

  it('enforces CSIR-NET choose-N-of-M section maxAttempt cap', () => {
    const examConfig = {
      markingSchemes: { 'csir-part-b': { correct: 3.5, incorrect: -0.875, unattempted: 0 } },
      sections: [{ id: 'part-b', maxAttempt: 2 }],
    };
    const questions = [
      { id: 'Q1', type: 'mcq_single', subject: 'physics', chapter: 'kinematics', sectionId: 'part-b', marking: { ref: 'csir-part-b' } },
      { id: 'Q2', type: 'mcq_single', subject: 'physics', chapter: 'kinematics', sectionId: 'part-b', marking: { ref: 'csir-part-b' } },
      { id: 'Q3', type: 'mcq_single', subject: 'physics', chapter: 'kinematics', sectionId: 'part-b', marking: { ref: 'csir-part-b' } },
    ];
    const solutionsById = {
      Q1: { answer: { correct: ['A'] } },
      Q2: { answer: { correct: ['A'] } },
      Q3: { answer: { correct: ['A'] } },
    };
    const result = evaluateTest({
      questions,
      solutionsById,
      responses: { Q1: 'A', Q2: 'A', Q3: 'A' },
      examConfig,
    });

    expect(result.correctCount).toBe(2);
    expect(result.ignoredOverflowCount).toBe(1);
    expect(result.totalScore).toBe(7);
  });

  it('shuffles options deterministically per attempt seed', () => {
    const opts = [{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }];
    const s1 = seededShuffle(opts, 'attempt-123:PHY-KIN-000001').map((o) => o.id);
    const s2 = seededShuffle(opts, 'attempt-123:PHY-KIN-000001').map((o) => o.id);
    expect(s1).toEqual(s2);
    expect(s1.sort()).toEqual(['A', 'B', 'C', 'D']);
  });
});
