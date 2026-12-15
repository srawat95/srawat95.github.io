/**
 * Navigation, syllabus availability, and cross-linking helpers derived from /data/taxonomy.json & /data/manifest.json.
 */
import fs from 'node:fs';
import path from 'node:path';

const isProd = process.env.ELEVENTY_ENV === 'production';

function hasLiveNotePage(subjectId, chapterId) {
  const notePath = path.resolve('src/content/notes/en', subjectId, `${chapterId}.md`);
  if (!fs.existsSync(notePath)) return false;
  if (!isProd) return true;
  const head = fs.readFileSync(notePath, 'utf8').slice(0, 2000);
  const statusMatch = head.match(/^status:\s*['"]?([a-zA-Z0-9_-]+)['"]?/m);
  return !statusMatch || statusMatch[1] === 'published';
}

function loadChapterQuestions(subjectId, chapterId) {
  const qPath = path.resolve('data/questions', subjectId, `${chapterId}.json`);
  if (!fs.existsSync(qPath)) return [];
  const data = JSON.parse(fs.readFileSync(qPath, 'utf8'));
  return (data.questions || []).filter((q) => !isProd || q.status === 'published');
}

function attachTopicQuestions(topics, questions) {
  return (topics || []).map((t) => ({
    ...t,
    questionIds: questions
      .filter((q) => (q.topics || []).includes(t.id))
      .map((q) => q.id),
  }));
}

export default function () {
  const taxonomy = JSON.parse(fs.readFileSync(path.resolve('data/taxonomy.json'), 'utf8'));
  let manifest = { totals: { byChapter: {} } };
  const manifestPath = path.resolve('data/manifest.json');
  if (fs.existsSync(manifestPath)) {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  }
  const countByChapter = manifest?.totals?.byChapter || {};

  const examSubjects = [];
  const chaptersFlat = [];
  const subjects = [];
  const chapterQuestionsCache = new Map();

  const getQuestions = (subjId, chId) => {
    const key = `${subjId}/${chId}`;
    if (!chapterQuestionsCache.has(key)) {
      chapterQuestionsCache.set(key, loadChapterQuestions(subjId, chId));
    }
    return chapterQuestionsCache.get(key);
  };

  for (const subj of taxonomy.subjects || []) {
    const resolvedChapters = [];
    for (const ch of subj.chapters || []) {
      const hasNote = hasLiveNotePage(subj.id, ch.id);
      const qs = getQuestions(subj.id, ch.id);
      const questionCount = Number(countByChapter[`${subj.id}/${ch.id}`] ?? qs.length);
      const questionIds = qs.map((q) => q.id);
      const topicsWithQs = attachTopicQuestions(ch.topics, qs);
      const noteUrl = `/${subj.id}/${ch.id}/`;
      const practiceUrl = `/${subj.id}/${ch.id}/practice/`;
      const chapterUrl = hasNote ? noteUrl : practiceUrl;

      resolvedChapters.push({
        ...ch,
        topics: topicsWithQs,
        hasNote,
        questionCount,
        questionIds,
        noteUrl,
        practiceUrl,
        chapterUrl,
      });

      chaptersFlat.push({
        subjectId: subj.id,
        subjectName: subj.name,
        chapterId: ch.id,
        chapterName: ch.name,
        chapterNameHi: ch.nameHi || ch.name,
        code: ch.code,
        exams: ch.exams || [],
        prerequisites: ch.prerequisites || [],
        topics: topicsWithQs,
        hasNote,
        questionCount,
        questionIds,
        chapterUrl,
        noteUrl,
        practiceUrl,
      });
    }
    subjects.push({
      id: subj.id,
      code: subj.code,
      name: subj.name,
      nameHi: subj.nameHi,
      chapters: resolvedChapters,
    });
  }

  for (const exam of taxonomy.exams || []) {
    for (const subj of taxonomy.subjects || []) {
      const matchingChapters = (subj.chapters || [])
        .filter((c) => (c.exams || []).includes(exam.id))
        .map((ch) => {
          const hasNote = hasLiveNotePage(subj.id, ch.id);
          const qs = getQuestions(subj.id, ch.id);
          const questionCount = Number(countByChapter[`${subj.id}/${ch.id}`] ?? qs.length);
          const questionIds = qs.map((q) => q.id);
          const noteUrl = `/${subj.id}/${ch.id}/`;
          const practiceUrl = `/${subj.id}/${ch.id}/practice/`;
          const examTopics = attachTopicQuestions(
            (ch.topics || []).filter((t) => !t.exams || t.exams.includes(exam.id)),
            qs
          );
          return {
            ...ch,
            hasNote,
            questionCount,
            questionIds,
            noteUrl,
            practiceUrl,
            chapterUrl: hasNote ? noteUrl : practiceUrl,
            examTopics,
          };
        });

      if (matchingChapters.length > 0) {
        examSubjects.push({
          exam,
          subject: subj,
          chapters: matchingChapters,
        });
      }
    }
  }

  return {
    subjects,
    examSubjects,
    chaptersFlat,
  };
}
