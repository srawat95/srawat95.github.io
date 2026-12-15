<?php
/**
 * Dynamic Exam Syllabus Roadmaps Viewer (Directory & Interactive Hierarchical Diagram).
 * Routes: /roadmaps/ and /roadmaps/{exam}/
 * Reflects live edits made via /admin/taxonomy.php, /admin/notes.php & /admin/questions.php.
 */
declare(strict_types=1);
require_once __DIR__ . '/inc-site-shell.php';

$tax = se_load_taxonomy();
$manifest = se_read_json(SE_DATA_DIR . '/manifest.json', []);
$countsByChap = $manifest['totals']['byChapter'] ?? [];
$examId = trim((string)($_GET['exam'] ?? ''));

$qCache = [];
$getChapQs = function (string $s, string $c) use (&$qCache): array {
    $k = "{$s}/{$c}";
    if (!isset($qCache[$k])) {
        $bundle = se_read_json(SE_DATA_DIR . "/questions/{$s}/{$c}.json", ['questions' => []]);
        $qCache[$k] = array_values(array_filter($bundle['questions'] ?? [], fn($q) => ($q['status'] ?? '') === 'published'));
    }
    return $qCache[$k];
};

header('Cache-Control: public, max-age=60, must-revalidate');

if ($examId === '') {
    se_render_public_shell_start([
        'taxonomy' => $tax,
        'title' => 'Exam Syllabus Roadmaps',
        'description' => 'Visual hierarchical syllabus roadmaps with live progress tracking.',
        'currentUrl' => '/roadmaps/',
    ]);
    ?>
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">Roadmaps</span>
    </nav>
    <header class="roadmap-page-head">
      <div>
        <span class="badge">Visual Study Guides</span>
        <h1>Exam Syllabus Roadmaps</h1>
        <p class="roadmap-toolbar__sub">Select an exam below to explore its hierarchical syllabus diagram. Cards fill with blue as you cover topics and solve related questions.</p>
      </div>
    </header>
    <div class="card-grid" id="roadmaps-directory-grid">
      <?php foreach ($tax['exams'] ?? [] as $ex): ?>
        <?php
        $cfg = se_read_json(SE_DATA_DIR . '/exams/' . $ex['id'] . '.json', []);
        $subjCount = 0;
        $chCount = 0;
        $chKeys = [];
        $topicKeys = [];
        $qIds = [];
        $subjList = [];
        foreach ($tax['subjects'] ?? [] as $s) {
            $matched = array_values(array_filter($s['chapters'] ?? [], fn($c) => in_array($ex['id'], $c['exams'] ?? [], true)));
            if (empty($matched)) continue;
            $subjCount++;
            $subjList[] = $s;
            foreach ($matched as $c) {
                $chCount++;
                $chKey = $s['id'] . '/' . $c['id'];
                $chKeys[] = $chKey;
                foreach ($c['topics'] ?? [] as $t) {
                    if (empty($t['exams']) || in_array($ex['id'], $t['exams'], true)) {
                        $topicKeys[] = $chKey . '/' . $t['id'];
                    }
                }
                foreach ($getChapQs($s['id'], $c['id']) as $q) {
                    $qIds[$q['id']] = true;
                }
            }
        }
        ?>
        <article
          class="card roadmap-fill-box"
          data-roadmap-summary="<?php echo se_h($ex['id']); ?>"
          data-chapters="<?php echo se_h(implode(',', $chKeys)); ?>"
          data-topics="<?php echo se_h(implode(',', $topicKeys)); ?>"
          data-question-ids="<?php echo se_h(implode(',', array_keys($qIds))); ?>"
        >
          <div>
            <div class="actions-row" style="justify-content: space-between;">
              <span class="badge"><?php echo se_h($ex['shortName']); ?></span>
              <span class="badge" data-roadmap-summary-count>0% covered</span>
            </div>
            <h2 style="margin: var(--space-2) 0 var(--space-1); font-size: var(--text-lg);"><?php echo se_h($ex['name']); ?></h2>
            <p>
              <?php echo $subjCount; ?> Subject(s) &middot; <?php echo $chCount; ?> Chapter(s)
              <?php if (!empty($cfg)): ?> &middot; <?php echo (int)$cfg['durationMinutes']; ?> min &middot; <?php echo (int)$cfg['totalMarks']; ?> marks<?php endif; ?>
            </p>
            <div class="actions-row" style="margin-top: var(--space-2);">
              <?php foreach ($subjList as $sl): ?>
                <span class="badge" data-subject="<?php echo se_h($sl['id']); ?>"><?php echo se_h($sl['name']); ?></span>
              <?php endforeach; ?>
            </div>
            <div class="progress-track" style="margin-top: var(--space-3);">
              <div class="progress-fill" data-roadmap-summary-bar style="width: 0%;"></div>
            </div>
          </div>
          <div class="actions-row">
            <a href="/roadmaps/<?php echo se_h($ex['id']); ?>/" class="btn btn--primary" style="flex: 1 1 auto;">Open <?php echo se_h($ex['shortName']); ?> Roadmap &rarr;</a>
            <a href="/<?php echo se_h($ex['id']); ?>/" class="btn">Exam Pattern</a>
          </div>
        </article>
      <?php endforeach; ?>
    </div>
    <?php
    se_render_public_shell_end();
    exit;
}

if (!se_is_valid_slug($examId)) se_serve_404();
$exam = se_find_exam($tax, $examId);
if (!$exam) se_serve_404();
$cfg = se_read_json(SE_DATA_DIR . "/exams/{$examId}.json", []);

$examSubjects = [];
$totalChapters = 0;
foreach ($tax['subjects'] ?? [] as $s) {
    $matched = array_values(array_filter($s['chapters'] ?? [], fn($c) => in_array($examId, $c['exams'] ?? [], true)));
    if (!empty($matched)) {
        $totalChapters += count($matched);
        $examSubjects[] = ['subject' => $s, 'chapters' => $matched];
    }
}

se_render_public_shell_start([
    'taxonomy' => $tax,
    'title' => $exam['name'] . ' — Interactive Syllabus Roadmap',
    'description' => 'Hierarchical interactive syllabus roadmap for ' . $exam['name'],
    'currentUrl' => "/roadmaps/{$examId}/",
]);
?>
<nav class="breadcrumbs" aria-label="Breadcrumb">
  <a href="/">Home</a>
  <span aria-hidden="true">/</span>
  <a href="/roadmaps/">Roadmaps</a>
  <span aria-hidden="true">/</span>
  <span aria-current="page"><?php echo se_h($exam['name']); ?></span>
</nav>

<nav class="actions-row" aria-label="Switch exam roadmap" style="margin-bottom: var(--space-3);">
  <?php foreach ($tax['exams'] ?? [] as $ex): ?>
    <a href="/roadmaps/<?php echo se_h($ex['id']); ?>/" class="exam-pill" <?php if ($ex['id'] === $examId) echo 'aria-current="page"'; ?>><?php echo se_h($ex['shortName']); ?></a>
  <?php endforeach; ?>
</nav>

<header class="roadmap-page-head">
  <div>
    <span class="badge"><?php echo se_h($exam['shortName']); ?> Syllabus Roadmap</span>
    <h1><?php echo se_h($exam['name']); ?> Roadmap</h1>
    <?php if (!empty($cfg)): ?>
      <p class="roadmap-page-meta">
        <span><strong><?php echo count($examSubjects); ?></strong> subject(s)</span>
        <span aria-hidden="true">&middot;</span>
        <span><strong><?php echo $totalChapters; ?></strong> chapter(s)</span>
        <span aria-hidden="true">&middot;</span>
        <span><strong><?php echo (int)$cfg['durationMinutes']; ?> min</strong> / <strong><?php echo (int)$cfg['totalMarks']; ?></strong> marks</span>
      </p>
    <?php endif; ?>
  </div>
  <div class="actions-row">
    <a href="/mock/?exam=<?php echo se_h($examId); ?>" class="btn btn--secondary">Take <?php echo se_h($exam['shortName']); ?> Mock</a>
    <a href="/<?php echo se_h($examId); ?>/" class="btn">Exam Pattern</a>
  </div>
</header>

<details class="accordion roadmap-notice">
  <summary>Verify Against Official <?php echo se_h($exam['shortName']); ?> Notification (checked <?php echo se_h((string)$exam['lastVerified']); ?>)</summary>
  <div style="padding-bottom: var(--space-3);">
    <p style="margin: 0 0 var(--space-2);"><?php echo se_h((string)($cfg['verificationNote'] ?? $exam['syllabusStatus'])); ?></p>
    <p style="margin: 0;">Official portal: <a href="<?php echo se_h((string)$exam['sourceUrl']); ?>" rel="noopener noreferrer"><?php echo se_h((string)$exam['sourceUrl']); ?></a></p>
  </div>
</details>

<section class="roadmap-shell" id="syllabus-roadmap" data-exam-id="<?php echo se_h($examId); ?>" aria-labelledby="roadmap-heading">
  <div class="roadmap-toolbar">
    <div class="roadmap-toolbar__top">
      <div>
        <h2 id="roadmap-heading" style="margin: 0;">Interactive Hierarchical Syllabus</h2>
        <p class="roadmap-toolbar__sub">Boxes fill with blue as you cover topics and solve related questions. Click any chapter or topic to open it.</p>
      </div>
      <div class="roadmap-progress-box">
        <div class="actions-row" style="justify-content: space-between;">
          <span style="font-size: var(--text-xs); font-weight: 700; color: var(--text-muted);">Syllabus Coverage</span>
          <span class="badge" id="roadmap-progress-badge">0% covered</span>
        </div>
        <div class="progress-track" style="margin-top: var(--space-1);">
          <div class="progress-fill" id="roadmap-progress-fill" style="width: 0%;"></div>
        </div>
      </div>
    </div>

    <div class="roadmap-toolbar__controls">
      <div style="flex: 1 1 240px; min-width: 0;">
        <label for="roadmap-filter-input" class="sr-only">Filter chapters and topics in this syllabus</label>
        <input type="search" id="roadmap-filter-input" placeholder="Filter chapters or topics..." style="width: 100%;">
      </div>
      <div class="actions-row" id="roadmap-subject-filters" role="group" aria-label="Filter diagram by subject">
        <button type="button" class="chip" data-roadmap-subject="all" aria-pressed="true">All Subjects</button>
        <?php if (count($examSubjects) > 1): ?>
          <?php foreach ($examSubjects as $pair): ?>
            <button type="button" class="chip" data-roadmap-subject="<?php echo se_h($pair['subject']['id']); ?>" aria-pressed="false"><?php echo se_h($pair['subject']['name']); ?></button>
          <?php endforeach; ?>
        <?php endif; ?>
      </div>
      <div class="actions-row" id="roadmap-status-filters" role="group" aria-label="Filter diagram by completion status">
        <button type="button" class="chip" data-roadmap-status="all" aria-pressed="true">All</button>
        <button type="button" class="chip" data-roadmap-status="pending" aria-pressed="false">Remaining</button>
        <button type="button" class="chip" data-roadmap-status="done" aria-pressed="false">Done</button>
        <button type="button" class="btn btn--ghost" id="roadmap-toggle-all" aria-pressed="true">Collapse Topics</button>
      </div>
    </div>

    <div class="roadmap-legend" aria-label="Roadmap diagram key">
      <span class="roadmap-legend__item"><span class="roadmap-legend__swatch roadmap-legend__swatch--chapter" aria-hidden="true"></span><span>Chapter Hub</span></span>
      <span class="roadmap-legend__item"><span class="roadmap-legend__swatch roadmap-legend__swatch--fill" aria-hidden="true"></span><span>Blue Fill = Covered Topics + Questions</span></span>
      <span class="roadmap-legend__item"><span class="roadmap-legend__swatch roadmap-legend__swatch--topic" aria-hidden="true"></span><span>Topic &amp; Subtopics</span></span>
    </div>
  </div>

  <div class="roadmap-canvas">
    <div class="roadmap-root roadmap-fill-box" id="roadmap-root-box">
      <span class="badge" id="roadmap-root-pct">0% mastered</span>
      <strong><?php echo se_h($exam['name']); ?></strong>
      <span class="roadmap-root__meta"><?php echo count($examSubjects); ?> Subject(s) &middot; <?php echo $totalChapters; ?> Chapter(s)</span>
    </div>

    <div class="roadmap-tree">
      <?php foreach ($examSubjects as $pair): ?>
        <?php $s = $pair['subject']; ?>
        <section class="roadmap-subject" data-roadmap-subject-group="<?php echo se_h($s['id']); ?>" data-subject="<?php echo se_h($s['id']); ?>" aria-labelledby="subj-node-<?php echo se_h($s['id']); ?>">
          <div class="roadmap-subject-header">
            <div class="roadmap-subject-node roadmap-fill-box" data-subject="<?php echo se_h($s['id']); ?>">
              <div class="actions-row" style="justify-content: space-between; width: 100%;">
                <span class="badge" data-subject="<?php echo se_h($s['id']); ?>"><?php echo se_h($s['code']); ?></span>
                <span class="badge" data-subject-pct>0%</span>
              </div>
              <h3 id="subj-node-<?php echo se_h($s['id']); ?>" style="margin: var(--space-1) 0 0;"><?php echo se_h($s['name']); ?></h3>
              <a href="/<?php echo se_h($examId); ?>/<?php echo se_h($s['id']); ?>/" class="btn btn--ghost roadmap-subject-hub-link">
                <span>Open <?php echo se_h($s['name']); ?> Hub</span>
                <span aria-hidden="true">&rarr;</span>
              </a>
            </div>
          </div>

          <div class="roadmap-tier-list">
            <?php foreach ($pair['chapters'] as $ch): ?>
              <?php
              $chKey = $s['id'] . '/' . $ch['id'];
              $qs = $getChapQs($s['id'], $ch['id']);
              $qCount = (int)($countsByChap[$chKey] ?? count($qs));
              $chQIds = array_map(fn($q) => $q['id'], $qs);
              $hasNote = se_chapter_has_live_note($s['id'], $ch['id']);
              $noteUrl = '/' . $s['id'] . '/' . $ch['id'] . '/';
              $practiceUrl = $noteUrl . 'practice/';
              $chapterUrl = $hasNote ? $noteUrl : $practiceUrl;
              $chapTopics = array_values(array_filter($ch['topics'] ?? [], fn($t) => empty($t['exams']) || in_array($examId, $t['exams'], true)));
              $rows = max(1, (int)ceil(count($chapTopics) / 2));
              $searchParts = [$ch['name'], $s['name'], $ch['code']];
              foreach ($chapTopics as $t) {
                  $searchParts[] = $t['name'];
                  foreach ($t['subtopics'] ?? [] as $st) $searchParts[] = $st['name'];
              }
              $weightText = (string)($ch['weightageByExam'][$examId] ?? '');
              ?>
              <div
                class="roadmap-tier"
                data-chapter-tier="<?php echo se_h($chKey); ?>"
                data-subject="<?php echo se_h($s['id']); ?>"
                data-question-ids="<?php echo se_h(implode(',', $chQIds)); ?>"
                data-search="<?php echo se_h(strtolower(implode(' ', $searchParts))); ?>"
                data-completed="false"
                style="--rm-rows: <?php echo $rows; ?>;"
              >
                <article class="roadmap-chapter-card roadmap-fill-box" data-subject="<?php echo se_h($s['id']); ?>">
                  <div class="roadmap-chapter-card__meta">
                    <span class="badge" data-subject="<?php echo se_h($s['id']); ?>"><?php echo se_h($ch['code']); ?></span>
                    <span class="badge" data-chapter-pct>0%</span>
                    <?php if ($weightText !== ''): ?>
                      <span class="badge badge--warn"><?php echo se_h(mb_strimwidth($weightText, 0, 30, '...')); ?></span>
                    <?php endif; ?>
                    <button type="button" class="roadmap-done-btn" data-roadmap-done="<?php echo se_h($chKey); ?>" aria-pressed="false">Mark Done</button>
                  </div>
                  <a href="<?php echo se_h($chapterUrl); ?>" class="btn btn--primary roadmap-chapter-cta">
                    <span class="roadmap-btn-label"><?php echo se_h($ch['name']); ?></span>
                    <span class="roadmap-btn-arrow" aria-hidden="true">&rarr;</span>
                  </a>
                  <div class="roadmap-chapter-card__foot">
                    <?php if ($hasNote): ?>
                      <a href="<?php echo se_h($noteUrl); ?>" class="btn btn--secondary roadmap-sub-btn">Read Notes</a>
                      <a href="<?php echo se_h($practiceUrl); ?>" class="btn roadmap-sub-btn">Practice (<?php echo $qCount; ?> Qs)</a>
                    <?php else: ?>
                      <a href="<?php echo se_h($practiceUrl); ?>" class="btn btn--secondary roadmap-sub-btn">Practice (<?php echo $qCount; ?> Qs)</a>
                      <span class="badge">Notes Soon</span>
                    <?php endif; ?>
                    <?php if (!empty($chapTopics)): ?>
                      <button type="button" class="btn btn--ghost roadmap-topics-toggle" data-roadmap-topics-toggle aria-expanded="true">Topics (<?php echo count($chapTopics); ?>)</button>
                    <?php endif; ?>
                  </div>
                </article>

                <?php foreach ($chapTopics as $tIdx => $topic): ?>
                  <?php
                  $side = ($tIdx % 2 === 0) ? 'left' : 'right';
                  $rowNum = intdiv($tIdx, 2) + 1;
                  $tQIds = array_values(array_map(
                      fn($q) => $q['id'],
                      array_filter($qs, fn($q) => in_array($topic['id'], $q['topics'] ?? [], true))
                  ));
                  $tSearch = [$topic['name']];
                  foreach ($topic['subtopics'] ?? [] as $sub) $tSearch[] = $sub['name'];
                  ?>
                  <div
                    class="roadmap-topic-node roadmap-topic-node--<?php echo $side; ?> roadmap-fill-box"
                    data-side="<?php echo $side; ?>"
                    data-roadmap-topic-branch
                    data-topic-key="<?php echo se_h($chKey . '/' . $topic['id']); ?>"
                    data-chapter-key="<?php echo se_h($chKey); ?>"
                    data-question-ids="<?php echo se_h(implode(',', $tQIds)); ?>"
                    data-search="<?php echo se_h(strtolower(implode(' ', $tSearch))); ?>"
                    style="--rm-row: <?php echo $rowNum; ?>;"
                  >
                    <a href="<?php echo se_h($chapterUrl); ?>" class="roadmap-topic-link">
                      <span class="roadmap-topic-link__title"><?php echo se_h($topic['name']); ?></span>
                      <span class="roadmap-topic-link__go" aria-hidden="true">&rarr;</span>
                    </a>
                    <?php if (!empty($topic['subtopics'])): ?>
                      <ul class="roadmap-subtopics" aria-label="<?php echo se_h($topic['name']); ?> subtopics">
                        <?php foreach ($topic['subtopics'] as $sub): ?>
                          <li><a href="<?php echo se_h($chapterUrl); ?>" class="roadmap-subtopic-chip"><?php echo se_h($sub['name']); ?></a></li>
                        <?php endforeach; ?>
                      </ul>
                    <?php endif; ?>
                    <div class="roadmap-topic-node__foot">
                      <span class="badge" data-topic-pct>0%</span>
                      <button type="button" class="roadmap-topic-done-btn" data-roadmap-topic-done="<?php echo se_h($chKey . '/' . $topic['id']); ?>" aria-pressed="false">Cover Topic</button>
                    </div>
                  </div>
                <?php endforeach; ?>
              </div>
            <?php endforeach; ?>
          </div>
        </section>
      <?php endforeach; ?>
    </div>

    <div class="empty-state" id="roadmap-empty-state" hidden>
      <p style="margin: 0 0 var(--space-3); font-weight: 700;">No syllabus chapters or topics match this filter.</p>
      <button type="button" class="btn btn--primary" id="roadmap-reset-filters">Reset Syllabus Filters</button>
    </div>
  </div>
</section>
<?php
se_render_public_shell_end();
