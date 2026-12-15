import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';

let testEnv;

describe('Firestore Security Rules (Emulator)', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'shivam-explains-test',
      firestore: {
        rules: fs.readFileSync('firestore.rules', 'utf8'),
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  afterAll(async () => {
    if (testEnv) await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  it('denies all unauthenticated reads and writes', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonDb, 'users', 'user-a')));
    await assertFails(setDoc(doc(anonDb, 'users', 'user-a'), { uid: 'user-a' }));
  });

  it('denies cross-user read and write access', async () => {
    const dbA = testEnv.authenticatedContext('user-a').firestore();
    const dbB = testEnv.authenticatedContext('user-b').firestore();

    await assertSucceeds(
      setDoc(doc(dbA, 'users', 'user-a'), {
        uid: 'user-a',
        preferredLang: 'en',
        updatedAt: 1000,
      })
    );

    await assertFails(getDoc(doc(dbB, 'users', 'user-a')));
    await assertFails(
      setDoc(doc(dbB, 'users', 'user-a', 'progress', 'PHY-KIN-000001'), {
        questionId: 'PHY-KIN-000001',
        subject: 'physics',
        chapter: 'kinematics',
        attempted: true,
        correct: true,
        attemptsCount: 1,
        timeSpentSec: 30,
        bookmarked: false,
        note: '',
        srs: null,
        updatedAt: 1000,
      })
    );
  });

  it('allows owner writes for valid progress and rejects oversized notes or extra fields', async () => {
    const dbA = testEnv.authenticatedContext('user-a').firestore();
    const validRef = doc(dbA, 'users', 'user-a', 'progress', 'PHY-KIN-000001');

    await assertSucceeds(
      setDoc(validRef, {
        questionId: 'PHY-KIN-000001',
        subject: 'physics',
        chapter: 'kinematics',
        attempted: true,
        correct: true,
        attemptsCount: 1,
        timeSpentSec: 45,
        bookmarked: true,
        note: 'Use v_rel = v_A + v_B',
        srs: null,
        updatedAt: 1000,
      })
    );

    // Reject note > 1000 chars
    await assertFails(
      setDoc(validRef, {
        questionId: 'PHY-KIN-000001',
        subject: 'physics',
        chapter: 'kinematics',
        attempted: true,
        correct: true,
        attemptsCount: 1,
        timeSpentSec: 45,
        bookmarked: true,
        note: 'x'.repeat(1005),
        srs: null,
        updatedAt: 1000,
      })
    );

    // Reject unexpected extra fields (e.g. storing full question text)
    await assertFails(
      setDoc(validRef, {
        questionId: 'PHY-KIN-000001',
        subject: 'physics',
        chapter: 'kinematics',
        attempted: true,
        correct: true,
        attemptsCount: 1,
        timeSpentSec: 45,
        bookmarked: true,
        note: '',
        srs: null,
        statement: 'Forbidden large question text',
        updatedAt: 1000,
      })
    );

    await assertSucceeds(deleteDoc(validRef));
  });
});
