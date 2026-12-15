/**
 * Practice & test analytics engine.
 * Computes accuracy, time vs. ideal time, topic-wise strengths/weaknesses,
 * attempt-strategy insights, and score trends.
 */

/**
 * Builds detailed post-test analytics from an evaluation result and per-question timings.
 * @param {any} evaluation - Output of evaluateTest()
 * @param {Record<string, number>} timeSpentById - seconds spent per questionId
 */
export function buildAttemptAnalytics(evaluation, timeSpentById = {}) {
  const topicStats = new Map();
  let totalAttemptTime = 0;
  let totalIdealTime = 0;
  let fastMistakes = 0;
  let slowCorrect = 0;
  let timeSinkWrong = 0;

  for (const item of evaluation.perQuestion || []) {
    const spent = Number(timeSpentById[item.questionId] || 0);
    const ideal = Number(item.idealTimeSec || 90);
    totalAttemptTime += spent;
    if (item.status !== 'unattempted') {
      totalIdealTime += ideal;
    }

    if (item.status === 'incorrect' && spent > 0 && spent < ideal * 0.35) {
      fastMistakes += 1;
    } else if (item.status === 'incorrect' && spent > ideal * 1.4) {
      timeSinkWrong += 1;
    } else if ((item.status === 'correct' || item.status === 'bonus') && spent > ideal * 1.5) {
      slowCorrect += 1;
    }

    for (const topic of item.topics || ['general']) {
      if (!topicStats.has(topic)) {
        topicStats.set(topic, {
          topic,
          total: 0,
          attempted: 0,
          correct: 0,
          incorrect: 0,
          marks: 0,
          maxMarks: 0,
          timeSec: 0,
        });
      }
      const stat = topicStats.get(topic);
      stat.total += 1;
      stat.marks += item.marks;
      stat.maxMarks += item.maxMarks;
      stat.timeSec += spent;
      if (item.status !== 'unattempted') stat.attempted += 1;
      if (item.status === 'correct' || item.status === 'bonus') stat.correct += 1;
      if (item.status === 'incorrect') stat.incorrect += 1;
    }
  }

  const topics = Array.from(topicStats.values()).map((t) => ({
    ...t,
    accuracyPct: t.attempted > 0 ? Number(((t.correct / t.attempted) * 100).toFixed(1)) : 0,
  }));

  const strengths = topics.filter((t) => t.attempted > 0 && t.accuracyPct >= 75);
  const weaknesses = topics.filter((t) => t.attempted > 0 && t.accuracyPct < 50);

  const insights = [];
  if (fastMistakes > 0) {
    insights.push(
      `${fastMistakes} question(s) answered wrong in under 35% of ideal time — watch out for rushed reading or hasty guessing.`
    );
  }
  if (timeSinkWrong > 0) {
    insights.push(
      `${timeSinkWrong} question(s) took >1.4x ideal time and still missed — practice skipping stuck problems earlier.`
    );
  }
  if (slowCorrect > 0) {
    insights.push(
      `${slowCorrect} correct answer(s) took >1.5x ideal time — revisit standard shortcuts for those topics.`
    );
  }
  if (evaluation.ignoredOverflowCount > 0) {
    insights.push(
      `${evaluation.ignoredOverflowCount} response(s) exceeded the section attempt cap (choose-N-of-M) and were excluded from scoring.`
    );
  }
  if (insights.length === 0 && evaluation.correctCount > 0) {
    insights.push('Balanced pacing and accuracy across attempted questions.');
  }

  return {
    totalTimeSec: totalAttemptTime,
    totalIdealTimeSec: totalIdealTime,
    avgTimePerAttemptedSec:
      evaluation.correctCount + evaluation.incorrectCount + evaluation.partialCount > 0
        ? Math.round(
            totalAttemptTime /
              (evaluation.correctCount + evaluation.incorrectCount + evaluation.partialCount)
          )
        : 0,
    topics,
    strengths,
    weaknesses,
    insights,
  };
}

/**
 * Computes score trend across past submitted attempts.
 * @param {Array<any>} attempts
 */
export function buildScoreTrend(attempts) {
  return attempts
    .filter((a) => a.submittedAt && a.evaluation)
    .sort((a, b) => a.submittedAt - b.submittedAt)
    .map((a) => ({
      attemptId: a.attemptId,
      mode: a.mode,
      examId: a.examId || null,
      date: new Date(a.submittedAt).toISOString().split('T')[0],
      score: a.evaluation.totalScore,
      maxScore: a.evaluation.maxScore,
      accuracyPct: a.evaluation.accuracyPct,
    }));
}

/**
 * Triggers a JSON download of attempt results & analytics in the browser.
 * @param {any} exportPayload
 * @param {string} filename
 */
export function downloadJsonExport(exportPayload, filename = 'shivam-explains-result.json') {
  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
