<?php
/**
 * Admin Interactive Question & Solution Bank CRUD (/data/questions & /data/solutions).
 * Validates strictly against question.schema.json + solution.schema.json and rebuilds manifest.json.
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';
require_once __DIR__ . '/inc/data-ops.php';
require_once __DIR__ . '/inc/layout.php';

se_boot_admin(true);
$tax = se_load_taxonomy();

$subjectId = (string)($_GET['subject'] ?? $_POST['subject'] ?? ($tax['subjects'][0]['id'] ?? 'physics'));
$subjObj = se_find_subject($tax, $subjectId) ?? ($tax['subjects'][0] ?? null);
$subjectId = $subjObj['id'] ?? 'physics';

$chapterId = (string)($_GET['chapter'] ?? $_POST['chapter'] ?? ($subjObj['chapters'][0]['id'] ?? 'kinematics'));
$chapObj = se_find_chapter($tax, $subjectId, $chapterId) ?? ($subjObj['chapters'][0] ?? null);
$chapterId = $chapObj['id'] ?? 'kinematics';

$qPath = SE_DATA_DIR . "/questions/{$subjectId}/{$chapterId}.json";
$sPath = SE_DATA_DIR . "/solutions/{$subjectId}/{$chapterId}.json";

$qBundle = se_read_json($qPath, ['schemaVersion' => 1, 'subject' => $subjectId, 'chapter' => $chapterId, 'questions' => []]);
$sBundle = se_read_json($sPath, ['schemaVersion' => 1, 'subject' => $subjectId, 'chapter' => $chapterId, 'solutions' => []]);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    se_verify_csrf();
    try {
        $today = gmdate('Y-m-d');
        $rawId = strtoupper(trim((string)($_POST['qid'] ?? '')));
        $id = $rawId !== '' ? $rawId : se_generate_next_id($subjectId, $chapterId);

        $exams = array_values(array_filter((array)($_POST['exams'] ?? []), fn($v) => se_is_valid_slug((string)$v)));
        $topics = array_values(array_filter((array)($_POST['topics'] ?? []), fn($v) => se_is_valid_slug((string)$v)));

        $buildOpts = function (string $suffix) use ($_POST): array {
            $opts = [];
            foreach (['A', 'B', 'C', 'D'] as $letter) {
                $t = trim((string)($_POST["option_{$letter}{$suffix}"] ?? ''));
                if ($t !== '') $opts[] = ['id' => $letter, 'text' => $t];
            }
            if ($suffix === '' && ($_POST['qtype'] ?? '') === 'true_false' && empty($opts)) {
                $opts = [['id' => 'TRUE', 'text' => 'True'], ['id' => 'FALSE', 'text' => 'False']];
            }
            return $opts;
        };

        $enOpts = $buildOpts('');
        $hiOpts = $buildOpts('_hi');

        $lang = [
            'en' => array_filter([
                'statement' => trim((string)($_POST['statement_en'] ?? '')),
                'paragraphText' => trim((string)($_POST['paragraph_en'] ?? '')) ?: null,
                'assertion' => trim((string)($_POST['assertion_en'] ?? '')) ?: null,
                'reason' => trim((string)($_POST['reason_en'] ?? '')) ?: null,
                'options' => !empty($enOpts) ? $enOpts : null,
            ], fn($v) => $v !== null),
        ];

        $stmtHi = trim((string)($_POST['statement_hi'] ?? ''));
        if ($stmtHi !== '') {
            $lang['hi'] = array_filter([
                'statement' => $stmtHi,
                'options' => !empty($hiOpts) ? $hiOpts : null,
            ], fn($v) => $v !== null);
        }

        $srcKind = (string)($_POST['source_kind'] ?? 'original');
        $source = [
            'kind' => in_array($srcKind, ['pyq', 'original', 'adapted'], true) ? $srcKind : 'original',
            'copyrightReview' => ($_POST['copyright_review'] ?? 'pending') === 'cleared' ? 'cleared' : 'pending',
        ];
        $srcExam = trim((string)($_POST['source_exam'] ?? ''));
        $srcYear = trim((string)($_POST['source_year'] ?? ''));
        $srcShift = trim((string)($_POST['source_shift'] ?? ''));
        if ($srcExam !== '') $source['exam'] = $srcExam;
        if ($srcYear !== '' && is_numeric($srcYear)) $source['year'] = (int)$srcYear;
        if ($srcShift !== '') $source['shift'] = $srcShift;

        $concepts = array_values(array_filter(array_map('trim', preg_split('/[|,]+/', (string)($_POST['concepts_tested'] ?? '')) ?: [])));
        $imgSrc = trim((string)($_POST['image_src'] ?? ''));
        $imgAlt = trim((string)($_POST['image_alt'] ?? ''));
        $images = $imgSrc !== '' ? [['src' => $imgSrc, 'alt' => $imgAlt]] : [];

        // Preserve createdAt if editing existing question
        $existingCreated = $today;
        $existingIdx = -1;
        foreach ($qBundle['questions'] ?? [] as $idx => $eq) {
            if (($eq['id'] ?? '') === $id) {
                $existingIdx = $idx;
                $existingCreated = (string)($eq['createdAt'] ?? $today);
                break;
            }
        }

        $status = (string)($_POST['status'] ?? 'draft');
        $depReason = trim((string)($_POST['deprecation_reason'] ?? ''));

        $qObj = [
            'id' => $id,
            'schemaVersion' => 1,
            'type' => (string)($_POST['qtype'] ?? 'mcq_single'),
            'exams' => $exams,
            'subject' => $subjectId,
            'chapter' => $chapterId,
            'topics' => $topics,
            'difficulty' => (int)($_POST['difficulty'] ?? 2),
            'source' => $source,
            'language' => $lang,
            'paragraphId' => trim((string)($_POST['paragraph_id'] ?? '')) ?: null,
            'marking' => ['ref' => trim((string)($_POST['marking_ref'] ?? '')) ?: ($exams[0] ?? 'jee-main')],
            'timeSeconds' => (int)($_POST['time_seconds'] ?? 90),
            'conceptsTested' => $concepts,
            'images' => $images,
            'status' => in_array($status, ['draft', 'review', 'published', 'deprecated'], true) ? $status : 'draft',
            'createdAt' => $existingCreated,
            'updatedAt' => $today,
            'reviewedBy' => trim((string)($_POST['reviewed_by'] ?? 'Pending Review')) ?: 'Pending Review',
        ];
        if ($status === 'deprecated' && $depReason !== '') {
            $qObj['deprecationReason'] = $depReason;
        }

        $ansRange = trim((string)($_POST['answer_range'] ?? ''));
        $ansVal = trim((string)($_POST['answer_value'] ?? ''));
        $ansTol = trim((string)($_POST['answer_tolerance'] ?? '0'));
        $ansUnit = trim((string)($_POST['answer_unit'] ?? ''));
        $ansCorrectRaw = trim((string)($_POST['correct_answer'] ?? ''));

        if ($ansRange !== '') {
            $bounds = array_map('trim', explode(':', $ansRange));
            $answer = count($bounds) === 2 ? ['range' => [(float)$bounds[0], (float)$bounds[1]]] : [];
        } elseif ($ansVal !== '' && is_numeric($ansVal)) {
            $answer = ['value' => (float)$ansVal, 'tolerance' => max(0.0, (float)$ansTol)];
            if ($ansUnit !== '') $answer['unit'] = $ansUnit;
        } else {
            $answer = ['correct' => array_values(array_filter(array_map('trim', preg_split('/[|,]+/', $ansCorrectRaw) ?: [])))];
        }

        $solBlock = ['en' => trim((string)($_POST['solution_en'] ?? ''))];
        $solHi = trim((string)($_POST['solution_hi'] ?? ''));
        if ($solHi !== '') $solBlock['hi'] = $solHi;

        $hints = array_values(array_filter(array_map('trim', preg_split('/\r?\n|\|/', (string)($_POST['hints'] ?? '')) ?: [])));
        $vidId = trim((string)($_POST['video_id'] ?? ''));
        $vidTitle = trim((string)($_POST['video_title'] ?? ''));
        $videoSol = $vidId !== '' ? ['provider' => 'youtube', 'videoId' => $vidId, 'title' => $vidTitle ?: 'Solution Video'] : null;

        $solObj = [
            'id' => $id,
            'answer' => $answer,
            'solution' => $solBlock,
            'hints' => $hints,
            'commonMistake' => trim((string)($_POST['common_mistake'] ?? '')),
            'videoSolution' => $videoSol,
        ];

        $errs = se_validate_question_pair($qObj, $solObj, $tax);
        if (!empty($errs)) {
            throw new RuntimeException(implode(' ', $errs));
        }

        if ($existingIdx !== -1) {
            $qBundle['questions'][$existingIdx] = $qObj;
        } else {
            $qBundle['questions'][] = $qObj;
        }
        if (!is_array($sBundle['solutions'] ?? null)) $sBundle['solutions'] = [];
        $sBundle['solutions'][$id] = $solObj;

        se_write_json_atomic($qPath, ['schemaVersion' => 1, 'subject' => $subjectId, 'chapter' => $chapterId, 'questions' => $qBundle['questions']]);
        se_write_json_atomic($sPath, ['schemaVersion' => 1, 'subject' => $subjectId, 'chapter' => $chapterId, 'solutions' => $sBundle['solutions']]);
        se_rebuild_manifest();
        se_flash_set('success', "Question {$id} saved and manifest rebuilt.");
        header('Location: /admin/questions.php?subject=' . urlencode($subjectId) . '&chapter=' . urlencode($chapterId) . '&edit=' . urlencode($id));
        exit;
    } catch (Throwable $e) {
        se_flash_set('error', $e->getMessage());
    }
}

$editId = (string)($_GET['edit'] ?? '');
$editQ = null;
$editS = null;
if ($editId !== '') {
    foreach ($qBundle['questions'] ?? [] as $q) {
        if (($q['id'] ?? '') === $editId) {
            $editQ = $q;
            $editS = $sBundle['solutions'][$editId] ?? null;
            break;
        }
    }
}

$optByLetter = [];
foreach ($editQ['language']['en']['options'] ?? [] as $o) $optByLetter[$o['id']] = $o['text'];
$optHiByLetter = [];
foreach ($editQ['language']['hi']['options'] ?? [] as $o) $optHiByLetter[$o['id']] = $o['text'];

se_admin_header('Question Bank', 'questions');
?>
<h1>Question &amp; Solution Bank</h1>

<section class="admin-panel">
  <form method="get" action="/admin/questions.php" class="actions-row" style="margin-bottom: var(--space-3);">
    <select name="subject" aria-label="Subject" onchange="this.form.submit()">
      <?php foreach ($tax['subjects'] ?? [] as $s): ?>
        <option value="<?php echo se_h($s['id']); ?>" <?php if ($s['id'] === $subjectId) echo 'selected'; ?>><?php echo se_h($s['name']); ?></option>
      <?php endforeach; ?>
    </select>
    <select name="chapter" aria-label="Chapter" onchange="this.form.submit()">
      <?php foreach ($subjObj['chapters'] ?? [] as $c): ?>
        <option value="<?php echo se_h($c['id']); ?>" <?php if ($c['id'] === $chapterId) echo 'selected'; ?>><?php echo se_h($c['name']); ?></option>
      <?php endforeach; ?>
    </select>
    <button type="submit" class="btn">Load Chapter</button>
    <a href="/admin/questions.php?subject=<?php echo urlencode($subjectId); ?>&chapter=<?php echo urlencode($chapterId); ?>" class="btn btn--secondary">+ New Question</a>
  </form>

  <div class="table-scroll">
    <table>
      <thead><tr><th>ID</th><th>Type</th><th>Difficulty</th><th>Topics</th><th>Status</th><th>Edit</th></tr></thead>
      <tbody>
        <?php foreach ($qBundle['questions'] ?? [] as $q): ?>
          <tr>
            <td><code><?php echo se_h($q['id']); ?></code></td>
            <td><?php echo se_h($q['type']); ?></td>
            <td><?php echo (int)$q['difficulty']; ?></td>
            <td><?php echo se_h(implode(', ', $q['topics'] ?? [])); ?></td>
            <td><span class="badge"><?php echo se_h($q['status']); ?></span></td>
            <td><a href="/admin/questions.php?subject=<?php echo urlencode($subjectId); ?>&chapter=<?php echo urlencode($chapterId); ?>&edit=<?php echo urlencode($q['id']); ?>" class="btn">Edit</a></td>
          </tr>
        <?php endforeach; ?>
        <?php if (empty($qBundle['questions'])): ?>
          <tr><td colspan="6">No questions in this chapter yet. Add one below!</td></tr>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</section>

<section class="admin-panel">
  <h2><?php echo $editQ ? 'Edit Question ' . se_h($editQ['id']) : 'Add New Question (' . se_h($chapObj['name'] ?? $chapterId) . ')'; ?></h2>
  <form method="post" action="/admin/questions.php?subject=<?php echo urlencode($subjectId); ?>&chapter=<?php echo urlencode($chapterId); ?>">
    <?php echo se_csrf_field(); ?>
    <input type="hidden" name="subject" value="<?php echo se_h($subjectId); ?>">
    <input type="hidden" name="chapter" value="<?php echo se_h($chapterId); ?>">

    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="qid">Question ID</label>
        <input type="text" id="qid" name="qid" value="<?php echo se_h($editQ['id'] ?? ''); ?>" placeholder="Leave blank for auto-ID" <?php if ($editQ) echo 'readonly'; ?>>
      </div>
      <div class="admin-field">
        <label for="qtype">Question Type</label>
        <select id="qtype" name="qtype">
          <?php foreach (SE_QUESTION_TYPES as $qt): ?>
            <option value="<?php echo $qt; ?>" <?php if (($editQ['type'] ?? 'mcq_single') === $qt) echo 'selected'; ?>><?php echo se_h($qt); ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="admin-field">
        <label for="qdiff">Difficulty (1–5)</label>
        <input type="number" id="qdiff" name="difficulty" min="1" max="5" value="<?php echo (int)($editQ['difficulty'] ?? 2); ?>" required>
      </div>
      <div class="admin-field">
        <label for="qtime">Time Budget (sec)</label>
        <input type="number" id="qtime" name="time_seconds" min="10" max="1800" value="<?php echo (int)($editQ['timeSeconds'] ?? 90); ?>" required>
      </div>
    </div>

    <div class="admin-split">
      <div class="admin-field">
        <label>Exams</label>
        <div class="admin-check-row">
          <?php $selExams = $editQ['exams'] ?? ($chapObj['exams'] ?? []); ?>
          <?php foreach ($tax['exams'] ?? [] as $ex): ?>
            <label class="admin-check-pill">
              <input type="checkbox" name="exams[]" value="<?php echo se_h($ex['id']); ?>" <?php if (in_array($ex['id'], $selExams, true)) echo 'checked'; ?>>
              <span><?php echo se_h($ex['shortName']); ?></span>
            </label>
          <?php endforeach; ?>
        </div>
      </div>
      <div class="admin-field">
        <label>Syllabus Topics</label>
        <div class="admin-check-row">
          <?php $selTopics = $editQ['topics'] ?? []; ?>
          <?php foreach ($chapObj['topics'] ?? [] as $t): ?>
            <label class="admin-check-pill">
              <input type="checkbox" name="topics[]" value="<?php echo se_h($t['id']); ?>" <?php if (in_array($t['id'], $selTopics, true) || (empty($selTopics) && $t === ($chapObj['topics'][0] ?? null))) echo 'checked'; ?>>
              <span><?php echo se_h($t['name']); ?></span>
            </label>
          <?php endforeach; ?>
        </div>
      </div>
    </div>

    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="qstatus">Status</label>
        <select id="qstatus" name="status">
          <?php foreach (['draft', 'review', 'published', 'deprecated'] as $st): ?>
            <option value="<?php echo $st; ?>" <?php if (($editQ['status'] ?? 'draft') === $st) echo 'selected'; ?>><?php echo ucfirst($st); ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="admin-field">
        <label for="qmark">Marking Scheme Ref</label>
        <input type="text" id="qmark" name="marking_ref" value="<?php echo se_h($editQ['marking']['ref'] ?? ($chapObj['exams'][0] ?? 'jee-main')); ?>" required>
      </div>
      <div class="admin-field">
        <label for="qsrc">Source Kind</label>
        <select id="qsrc" name="source_kind">
          <?php foreach (['original', 'pyq', 'adapted'] as $sk): ?>
            <option value="<?php echo $sk; ?>" <?php if (($editQ['source']['kind'] ?? 'original') === $sk) echo 'selected'; ?>><?php echo strtoupper($sk); ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="admin-field">
        <label for="qcr">Copyright Review</label>
        <select id="qcr" name="copyright_review">
          <option value="cleared" <?php if (($editQ['source']['copyrightReview'] ?? 'cleared') === 'cleared') echo 'selected'; ?>>Cleared (Original/Verified)</option>
          <option value="pending" <?php if (($editQ['source']['copyrightReview'] ?? '') === 'pending') echo 'selected'; ?>>Pending</option>
        </select>
      </div>
    </div>

    <div class="admin-split">
      <div class="admin-field">
        <label for="stmt-en">Question Statement (English, supports $LaTeX$)</label>
        <textarea id="stmt-en" name="statement_en" rows="6" data-admin-math-src="stmt-preview" required><?php echo se_h($editQ['language']['en']['statement'] ?? ''); ?></textarea>
      </div>
      <div class="admin-field">
        <label>Statement Live KaTeX Preview</label>
        <div id="stmt-preview" class="admin-preview-box" style="min-height: 150px;"></div>
      </div>
    </div>

    <div class="admin-form-grid">
      <?php foreach (['A', 'B', 'C', 'D'] as $letter): ?>
        <div class="admin-field">
          <label for="opt-<?php echo $letter; ?>">Option <?php echo $letter; ?> (if option-based)</label>
          <input type="text" id="opt-<?php echo $letter; ?>" name="option_<?php echo $letter; ?>" value="<?php echo se_h($optByLetter[$letter] ?? ''); ?>">
        </div>
      <?php endforeach; ?>
    </div>

    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="ans-correct">Correct Option(s) / Exact Answer(s)</label>
        <input type="text" id="ans-correct" name="correct_answer" value="<?php echo se_h(implode('|', $editS['answer']['correct'] ?? [])); ?>" placeholder="B  or  A|C  or  TRUE">
        <small>Use <code>|</code> for MSQ/MCQ-multi</small>
      </div>
      <div class="admin-field">
        <label for="ans-val">Numeric Value (for NAT/Numerical)</label>
        <input type="text" id="ans-val" name="answer_value" value="<?php echo isset($editS['answer']['value']) ? se_h((string)$editS['answer']['value']) : ''; ?>" placeholder="49.52">
      </div>
      <div class="admin-field">
        <label for="ans-tol">Tolerance &plusmn;</label>
        <input type="text" id="ans-tol" name="answer_tolerance" value="<?php echo isset($editS['answer']['tolerance']) ? se_h((string)$editS['answer']['tolerance']) : ''; ?>" placeholder="0.05">
      </div>
      <div class="admin-field">
        <label for="ans-range">Or Numeric Range (min:max)</label>
        <input type="text" id="ans-range" name="answer_range" value="<?php echo isset($editS['answer']['range']) ? se_h(implode(':', $editS['answer']['range'])) : ''; ?>" placeholder="10.0:10.5">
      </div>
    </div>

    <div class="admin-split">
      <div class="admin-field">
        <label for="sol-en">Step-by-Step Solution (English, $LaTeX$)</label>
        <textarea id="sol-en" name="solution_en" rows="6" data-admin-math-src="sol-preview" required><?php echo se_h($editS['solution']['en'] ?? ''); ?></textarea>
      </div>
      <div class="admin-field">
        <label>Solution Live KaTeX Preview</label>
        <div id="sol-preview" class="admin-preview-box" style="min-height: 150px;"></div>
      </div>
    </div>

    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="concepts">Concepts Tested (comma or |)</label>
        <input type="text" id="concepts" name="concepts_tested" value="<?php echo se_h(implode(' | ', $editQ['conceptsTested'] ?? [])); ?>" required placeholder="Relative velocity | Unit conversion">
      </div>
      <div class="admin-field">
        <label for="rev-by">Reviewed By</label>
        <input type="text" id="rev-by" name="reviewed_by" value="<?php echo se_h($editQ['reviewedBy'] ?? 'Shivam'); ?>" required>
      </div>
      <div class="admin-field">
        <label for="img-src">Diagram Image Path (optional)</label>
        <input type="text" id="img-src" name="image_src" value="<?php echo se_h($editQ['images'][0]['src'] ?? ''); ?>" placeholder="/img/q/PHY-KIN-000001.svg">
      </div>
      <div class="admin-field">
        <label for="img-alt">Diagram Alt Text</label>
        <input type="text" id="img-alt" name="image_alt" value="<?php echo se_h($editQ['images'][0]['alt'] ?? ''); ?>">
      </div>
    </div>

    <div class="admin-split">
      <div class="admin-field">
        <label for="hints">Progressive Hints (1 per line)</label>
        <textarea id="hints" name="hints" style="min-height: 80px;"><?php echo se_h(implode("\n", $editS['hints'] ?? [])); ?></textarea>
      </div>
      <div class="admin-field">
        <label for="mistake">Common Student Mistake</label>
        <textarea id="mistake" name="common_mistake" style="min-height: 80px;"><?php echo se_h($editS['commonMistake'] ?? ''); ?></textarea>
      </div>
    </div>

    <details class="accordion">
      <summary>Hindi Translation, Assertion/Paragraph, Video &amp; Deprecation Fields (Optional)</summary>
      <div class="admin-form-grid" style="margin-top: var(--space-3);">
        <div class="admin-field">
          <label for="stmt-hi">Hindi Statement</label>
          <textarea id="stmt-hi" name="statement_hi" style="min-height: 80px;"><?php echo se_h($editQ['language']['hi']['statement'] ?? ''); ?></textarea>
        </div>
        <div class="admin-field">
          <label for="sol-hi">Hindi Solution</label>
          <textarea id="sol-hi" name="solution_hi" style="min-height: 80px;"><?php echo se_h($editS['solution']['hi'] ?? ''); ?></textarea>
        </div>
      </div>
      <div class="admin-form-grid">
        <div class="admin-field"><label for="opt-A-hi">Hindi Opt A</label><input type="text" id="opt-A-hi" name="option_A_hi" value="<?php echo se_h($optHiByLetter['A'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="opt-B-hi">Hindi Opt B</label><input type="text" id="opt-B-hi" name="option_B_hi" value="<?php echo se_h($optHiByLetter['B'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="opt-C-hi">Hindi Opt C</label><input type="text" id="opt-C-hi" name="option_C_hi" value="<?php echo se_h($optHiByLetter['C'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="opt-D-hi">Hindi Opt D</label><input type="text" id="opt-D-hi" name="option_D_hi" value="<?php echo se_h($optHiByLetter['D'] ?? ''); ?>"></div>
      </div>
      <div class="admin-form-grid">
        <div class="admin-field"><label for="assert-en">Assertion Text</label><input type="text" id="assert-en" name="assertion_en" value="<?php echo se_h($editQ['language']['en']['assertion'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="reason-en">Reason Text</label><input type="text" id="reason-en" name="reason_en" value="<?php echo se_h($editQ['language']['en']['reason'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="para-en">Passage Text</label><input type="text" id="para-en" name="paragraph_en" value="<?php echo se_h($editQ['language']['en']['paragraphText'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="para-id">Passage Group ID</label><input type="text" id="para-id" name="paragraph_id" value="<?php echo se_h($editQ['paragraphId'] ?? ''); ?>"></div>
      </div>
      <div class="admin-form-grid">
        <div class="admin-field"><label for="vid-id">YouTube Solution ID</label><input type="text" id="vid-id" name="video_id" value="<?php echo se_h($editS['videoSolution']['videoId'] ?? ''); ?>" placeholder="dQw4w9WgXcQ"></div>
        <div class="admin-field"><label for="vid-title">Video Title</label><input type="text" id="vid-title" name="video_title" value="<?php echo se_h($editS['videoSolution']['title'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="src-exam">Source Exam (PYQ)</label><input type="text" id="src-exam" name="source_exam" value="<?php echo se_h($editQ['source']['exam'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="src-yr">Source Year</label><input type="number" id="src-yr" name="source_year" value="<?php echo isset($editQ['source']['year']) ? (int)$editQ['source']['year'] : ''; ?>"></div>
        <div class="admin-field"><label for="src-sh">Shift</label><input type="text" id="src-sh" name="source_shift" value="<?php echo se_h($editQ['source']['shift'] ?? ''); ?>"></div>
        <div class="admin-field"><label for="dep-rsn">Deprecation Reason</label><input type="text" id="dep-rsn" name="deprecation_reason" value="<?php echo se_h($editQ['deprecationReason'] ?? ''); ?>"></div>
      </div>
    </details>

    <button type="submit" class="btn btn--primary" style="margin-top: var(--space-3);">Save Question &amp; Rebuild Manifest</button>
  </form>
</section>
<?php se_admin_footer(true); ?>
