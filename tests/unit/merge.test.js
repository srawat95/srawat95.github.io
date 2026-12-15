import { describe, it, expect } from 'vitest';
import { mergeProgressRecords, mergeAttemptRecords } from '../../src/js/auth/merge.js';

describe('Guest-to-Account Deterministic Merge', () => {
  it('merges disjoint local and remote progress without losing any records', () => {
    const local = [{ questionId: 'Q1', bookmarked: true, updatedAt: 100 }];
    const remote = [{ questionId: 'Q2', bookmarked: false, updatedAt: 200 }];

    const { merged, toPushRemote, toSaveLocal } = mergeProgressRecords(local, remote);
    expect(merged.map((m) => m.questionId).sort()).toEqual(['Q1', 'Q2']);
    expect(toPushRemote).toHaveLength(1);
    expect(toPushRemote[0].questionId).toBe('Q1');
    expect(toSaveLocal).toHaveLength(1);
    expect(toSaveLocal[0].questionId).toBe('Q2');
  });

  it('picks newest updatedAt on conflict and preserves max attemptsCount', () => {
    const local = [{ questionId: 'Q1', correct: true, attemptsCount: 2, updatedAt: 500 }];
    const remote = [{ questionId: 'Q1', correct: false, attemptsCount: 4, updatedAt: 300 }];

    const { merged, toPushRemote, toSaveLocal } = mergeProgressRecords(local, remote);
    expect(merged[0].correct).toBe(true);
    expect(merged[0].attemptsCount).toBe(4);
    expect(toPushRemote).toHaveLength(1);
    expect(toSaveLocal).toHaveLength(0);
  });

  it('merges submitted test attempts cleanly', () => {
    const local = [{ attemptId: 'A1', submittedAt: 100, updatedAt: 100 }];
    const remote = [{ attemptId: 'A2', submittedAt: 200, updatedAt: 200 }];

    const { merged, toPushRemote, toSaveLocal } = mergeAttemptRecords(local, remote);
    expect(merged).toHaveLength(2);
    expect(toPushRemote.map((a) => a.attemptId)).toEqual(['A1']);
    expect(toSaveLocal.map((a) => a.attemptId)).toEqual(['A2']);
  });
});
