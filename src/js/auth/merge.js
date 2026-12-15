/**
 * Deterministic Guest-to-Account merge utilities.
 * Rule: latest `updatedAt` timestamp wins per item; never silently deletes local guest data.
 */

/**
 * Merges local IndexedDB question progress records with remote Firestore records.
 * @param {Array<any>} localList
 * @param {Array<any>} remoteList
 * @returns {{ merged: Array<any>, toPushRemote: Array<any>, toSaveLocal: Array<any> }}
 */
export function mergeProgressRecords(localList = [], remoteList = []) {
  const byId = new Map();
  const localMap = new Map(localList.map((r) => [r.questionId, r]));
  const remoteMap = new Map(remoteList.map((r) => [r.questionId, r]));
  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

  const toPushRemote = [];
  const toSaveLocal = [];

  for (const id of allIds) {
    const loc = localMap.get(id);
    const rem = remoteMap.get(id);

    if (loc && !rem) {
      byId.set(id, loc);
      toPushRemote.push(loc);
    } else if (!loc && rem) {
      byId.set(id, rem);
      toSaveLocal.push(rem);
    } else if (loc && rem) {
      const locTs = Number(loc.updatedAt || 0);
      const remTs = Number(rem.updatedAt || 0);
      // Union bookmark/attempts if timestamps tie; otherwise newest wins
      if (locTs >= remTs) {
        const mergedItem = {
          ...rem,
          ...loc,
          attemptsCount: Math.max(loc.attemptsCount || 0, rem.attemptsCount || 0),
        };
        byId.set(id, mergedItem);
        if (locTs > remTs) toPushRemote.push(mergedItem);
      } else {
        const mergedItem = {
          ...loc,
          ...rem,
          attemptsCount: Math.max(loc.attemptsCount || 0, rem.attemptsCount || 0),
        };
        byId.set(id, mergedItem);
        toSaveLocal.push(mergedItem);
      }
    }
  }

  return {
    merged: Array.from(byId.values()),
    toPushRemote,
    toSaveLocal,
  };
}

/**
 * Merges local and remote completed test summaries by attemptId (latest updatedAt wins).
 * @param {Array<any>} localAttempts
 * @param {Array<any>} remoteAttempts
 */
export function mergeAttemptRecords(localAttempts = [], remoteAttempts = []) {
  const localMap = new Map(localAttempts.map((a) => [a.attemptId, a]));
  const remoteMap = new Map(remoteAttempts.map((a) => [a.attemptId, a]));
  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

  const merged = [];
  const toPushRemote = [];
  const toSaveLocal = [];

  for (const id of allIds) {
    const loc = localMap.get(id);
    const rem = remoteMap.get(id);
    if (loc && !rem) {
      merged.push(loc);
      if (loc.submittedAt) toPushRemote.push(loc);
    } else if (!loc && rem) {
      merged.push(rem);
      toSaveLocal.push(rem);
    } else if (loc && rem) {
      const winner = Number(loc.updatedAt || 0) >= Number(rem.updatedAt || 0) ? loc : rem;
      merged.push(winner);
      if (winner === loc && Number(loc.updatedAt || 0) > Number(rem.updatedAt || 0)) {
        toPushRemote.push(winner);
      } else if (winner === rem && Number(rem.updatedAt || 0) > Number(loc.updatedAt || 0)) {
        toSaveLocal.push(winner);
      }
    }
  }

  return { merged, toPushRemote, toSaveLocal };
}
