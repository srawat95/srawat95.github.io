<?php
/**
 * Admin Exams, Subjects, Chapters & Topics Manager.
 * Writes directly to /data/taxonomy.json & /data/exams/{exam}.json and rebuilds manifest.json.
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';
require_once __DIR__ . '/inc/data-ops.php';
require_once __DIR__ . '/inc/layout.php';

se_boot_admin(true);
$tax = se_load_taxonomy();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    se_verify_csrf();
    $action = (string)($_POST['action'] ?? '');
    try {
        if ($action === 'save_subject') {
            $id = strtolower(trim((string)($_POST['subj_id'] ?? '')));
            $code = strtoupper(trim((string)($_POST['subj_code'] ?? '')));
            $name = trim((string)($_POST['subj_name'] ?? ''));
            $nameHi = trim((string)($_POST['subj_name_hi'] ?? ''));

            if (!se_is_valid_slug($id)) throw new RuntimeException('Subject ID must match lowercase slug (a-z, 0-9, -).');
            if (!se_is_valid_code($code)) throw new RuntimeException('Subject Code must be exactly 3 uppercase letters (e.g. PHY).');
            if (strlen($name) < 2) throw new RuntimeException('Subject Name is required.');

            $updated = false;
            foreach ($tax['subjects'] as &$s) {
                if ($s['id'] === $id) {
                    $s['code'] = $code;
                    $s['name'] = $name;
                    if ($nameHi !== '') $s['nameHi'] = $nameHi;
                    $updated = true;
                }
            }
            unset($s);
            if (!$updated) {
                $entry = ['id' => $id, 'code' => $code, 'name' => $name, 'chapters' => []];
                if ($nameHi !== '') $entry['nameHi'] = $nameHi;
                $tax['subjects'][] = $entry;
            }
            // Only validate chapter constraint once subject has chapters or skip empty-chapter check when seeding subject
            se_write_json_atomic(SE_DATA_DIR . '/taxonomy.json', $tax);
            se_flash_set('success', "Subject '{$name}' saved.");
        } elseif ($action === 'save_exam') {
            $id = strtolower(trim((string)($_POST['exam_id'] ?? '')));
            $name = trim((string)($_POST['exam_name'] ?? ''));
            $shortName = trim((string)($_POST['exam_short'] ?? ''));
            $family = (string)($_POST['exam_family'] ?? 'other');
            $sourceUrl = trim((string)($_POST['exam_url'] ?? 'https://shivamexplains.com/'));
            $syllabusStatus = trim((string)($_POST['exam_status'] ?? 'Verify against official exam notification.'));
            $duration = max(15, (int)($_POST['duration_min'] ?? 180));
            $totalMarks = max(10, (int)($_POST['total_marks'] ?? 300));
            $vcalc = !empty($_POST['virtual_calc']);

            if (!se_is_valid_slug($id)) throw new RuntimeException('Exam ID must match lowercase slug (e.g. gate-ee).');
            if (!in_array($family, ['jee', 'neet', 'gate', 'csir-net', 'other'], true)) $family = 'other';

            $today = gmdate('Y-m-d');
            $examEntry = [
                'id' => $id,
                'name' => $name,
                'shortName' => $shortName,
                'family' => $family,
                'sourceUrl' => $sourceUrl,
                'lastVerified' => $today,
                'syllabusStatus' => $syllabusStatus,
            ];
            $found = false;
            foreach ($tax['exams'] as &$ex) {
                if ($ex['id'] === $id) {
                    $ex = $examEntry;
                    $found = true;
                }
            }
            unset($ex);
            if (!$found) $tax['exams'][] = $examEntry;
            se_write_json_atomic(SE_DATA_DIR . '/taxonomy.json', $tax);

            $examCfgPath = SE_DATA_DIR . "/exams/{$id}.json";
            $existingCfg = se_read_json($examCfgPath, []);
            $sectionsRaw = trim((string)($_POST['sections_json'] ?? ''));
            $sections = $sectionsRaw !== '' ? json_decode($sectionsRaw, true) : ($existingCfg['sections'] ?? null);
            if ($sectionsRaw !== '' && !is_array($sections)) {
                throw new RuntimeException('Invalid Sections JSON format.');
            }
            if (!is_array($sections) || empty($sections)) {
                $sections = [[
                    'id' => 'sec-1',
                    'name' => 'General Section',
                    'subject' => $tax['subjects'][0]['id'] ?? 'physics',
                    'questionCount' => 30,
                    'maxAttempt' => 30,
                    'questionTypes' => ['mcq_single'],
                    'markingSchemeRef' => 'default',
                ]];
            }
            $markingSchemes = $existingCfg['markingSchemes'] ?? [
                'default' => ['correct' => 4, 'incorrect' => -1, 'unattempted' => 0, 'partial' => ['mode' => 'none']],
            ];
            $cfgOut = [
                'schemaVersion' => 1,
                'id' => $id,
                'name' => $name,
                'shortName' => $shortName,
                'durationMinutes' => $duration,
                'totalMarks' => $totalMarks,
                'verificationNote' => $syllabusStatus,
                'officialSourceUrl' => $sourceUrl,
                'lastVerified' => $today,
                'allowedTools' => [
                    'virtualCalculator' => $vcalc,
                    'roughPad' => true,
                    'periodicTable' => !empty($existingCfg['allowedTools']['periodicTable']),
                ],
                'markingSchemes' => $markingSchemes,
                'sections' => $sections,
            ];
            se_write_json_atomic($examCfgPath, $cfgOut);
            se_flash_set('success', "Exam '{$name}' saved to taxonomy & /data/exams/{$id}.json.");
        } elseif ($action === 'save_chapter') {
            $subjId = (string)($_POST['chap_subject'] ?? '');
            $chapId = strtolower(trim((string)($_POST['chap_id'] ?? '')));
            $chapCode = strtoupper(trim((string)($_POST['chap_code'] ?? '')));
            $chapName = trim((string)($_POST['chap_name'] ?? ''));
            $chapNameHi = trim((string)($_POST['chap_name_hi'] ?? ''));
            $exams = array_values(array_filter((array)($_POST['chap_exams'] ?? []), fn($v) => se_is_valid_slug((string)$v)));
            $topicsLines = trim((string)($_POST['chap_topics'] ?? ''));
            $weightageLines = trim((string)($_POST['chap_weightage'] ?? ''));
            $status = trim((string)($_POST['chap_status'] ?? 'Verify against official syllabus.'));

            if (!se_is_valid_slug($chapId)) throw new RuntimeException('Chapter ID must be lowercase slug (a-z, 0-9, -).');
            if (!se_is_valid_code($chapCode)) throw new RuntimeException('Chapter Code must be 3 uppercase letters (e.g. OPT).');
            if (empty($exams)) throw new RuntimeException('Select at least one target exam for this chapter.');

            // Parse topics: topic-slug | Topic Name | Subtopic 1; Subtopic 2
            $topics = [];
            foreach (preg_split('/\r?\n/', $topicsLines) ?: [] as $line) {
                $line = trim($line);
                if ($line === '') continue;
                $parts = array_map('trim', explode('|', $line));
                $tId = strtolower($parts[0] ?? '');
                $tName = $parts[1] ?? '';
                $subsRaw = $parts[2] ?? '';
                if (!se_is_valid_slug($tId) || strlen($tName) < 2) {
                    throw new RuntimeException("Invalid topic line: '{$line}'. Format: slug | Title | sub1; sub2");
                }
                $subtopics = [];
                foreach (array_filter(array_map('trim', explode(';', $subsRaw))) as $subName) {
                    $subSlug = se_slugify_heading($subName);
                    if ($subSlug !== '') {
                        $subtopics[] = ['id' => $subSlug, 'name' => $subName];
                    }
                }
                $topicObj = ['id' => $tId, 'name' => $tName, 'exams' => $exams];
                if (!empty($subtopics)) $topicObj['subtopics'] = $subtopics;
                $topics[] = $topicObj;
            }
            if (empty($topics)) throw new RuntimeException('Enter at least one topic line.');

            $weightage = [];
            foreach (preg_split('/\r?\n/', $weightageLines) ?: [] as $wLine) {
                if (!str_contains($wLine, ':')) continue;
                [$wExam, $wVal] = array_map('trim', explode(':', $wLine, 2));
                if (se_is_valid_slug($wExam) && $wVal !== '') {
                    $weightage[$wExam] = $wVal;
                }
            }

            $chapObj = [
                'id' => $chapId,
                'code' => $chapCode,
                'name' => $chapName,
                'exams' => $exams,
                'weightageByExam' => $weightage ?: new stdClass(),
                'syllabusStatus' => $status,
                'prerequisites' => [],
                'topics' => $topics,
            ];
            if ($chapNameHi !== '') $chapObj['nameHi'] = $chapNameHi;

            $subjFound = false;
            foreach ($tax['subjects'] as &$subj) {
                if ($subj['id'] !== $subjId) continue;
                $subjFound = true;
                $cUpdated = false;
                foreach ($subj['chapters'] as &$existing) {
                    if ($existing['id'] === $chapId) {
                        $chapObj['prerequisites'] = $existing['prerequisites'] ?? [];
                        $existing = $chapObj;
                        $cUpdated = true;
                    }
                }
                unset($existing);
                if (!$cUpdated) $subj['chapters'][] = $chapObj;
            }
            unset($subj);
            if (!$subjFound) throw new RuntimeException('Selected subject does not exist.');

            se_save_taxonomy($tax);
            se_ensure_chapter_bundles($subjId, $chapId);
            se_rebuild_manifest();
            se_flash_set('success', "Chapter '{$chapName}' saved and starter bundles initialized.");
        }
    } catch (Throwable $e) {
        se_flash_set('error', $e->getMessage());
    }
    header('Location: /admin/taxonomy.php');
    exit;
}

$editSubjId = (string)($_GET['edit_subject'] ?? '');
$editChapId = (string)($_GET['edit_chapter'] ?? '');
$editChap = ($editSubjId !== '' && $editChapId !== '') ? se_find_chapter($tax, $editSubjId, $editChapId) : null;

$editExamId = (string)($_GET['edit_exam'] ?? '');
$editExam = $editExamId !== '' ? se_find_exam($tax, $editExamId) : null;
$editExamCfg = $editExamId !== '' ? se_read_json(SE_DATA_DIR . "/exams/{$editExamId}.json", []) : [];

se_admin_header('Exams & Syllabus', 'taxonomy');
?>
<h1>Exams, Subjects &amp; Syllabus Manager</h1>

<section class="admin-panel">
  <h2><?php echo $editChap ? 'Edit Chapter: ' . se_h($editChap['name']) : 'Add or Update Chapter'; ?></h2>
  <form method="post" action="/admin/taxonomy.php">
    <?php echo se_csrf_field(); ?>
    <input type="hidden" name="action" value="save_chapter">
    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="chap-subj">Subject</label>
        <select id="chap-subj" name="chap_subject" required>
          <?php foreach ($tax['subjects'] ?? [] as $s): ?>
            <option value="<?php echo se_h($s['id']); ?>" <?php if (($editSubjId ?: '') === $s['id']) echo 'selected'; ?>>
              <?php echo se_h($s['name'] . ' (' . $s['code'] . ')'); ?>
            </option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="admin-field">
        <label for="chap-id">Chapter Slug ID</label>
        <input type="text" id="chap-id" name="chap_id" value="<?php echo se_h($editChap['id'] ?? ''); ?>" placeholder="electrostatics" pattern="[a-z0-9-]+" required>
        <small>URL becomes /{subject}/{id}/ (lowercase hyphens only)</small>
      </div>
      <div class="admin-field">
        <label for="chap-code">3-Letter Code</label>
        <input type="text" id="chap-code" name="chap_code" value="<?php echo se_h($editChap['code'] ?? ''); ?>" placeholder="ELC" pattern="[A-Za-z]{3}" maxlength="3" required>
        <small>Used inside Question IDs (e.g. PHY-ELC-000001)</small>
      </div>
    </div>

    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="chap-name">Chapter Title (English)</label>
        <input type="text" id="chap-name" name="chap_name" value="<?php echo se_h($editChap['name'] ?? ''); ?>" required>
      </div>
      <div class="admin-field">
        <label for="chap-name-hi">Chapter Title (Hindi, optional)</label>
        <input type="text" id="chap-name-hi" name="chap_name_hi" value="<?php echo se_h($editChap['nameHi'] ?? ''); ?>">
      </div>
    </div>

    <div class="admin-field">
      <label>Target Exams</label>
      <div class="admin-check-row">
        <?php foreach ($tax['exams'] ?? [] as $ex): ?>
          <?php $checked = in_array($ex['id'], $editChap['exams'] ?? [], true); ?>
          <label class="admin-check-pill">
            <input type="checkbox" name="chap_exams[]" value="<?php echo se_h($ex['id']); ?>" <?php if ($checked) echo 'checked'; ?>>
            <span><?php echo se_h($ex['shortName']); ?></span>
          </label>
        <?php endforeach; ?>
      </div>
    </div>

    <?php
    $topicText = '';
    foreach ($editChap['topics'] ?? [] as $t) {
        $subs = array_map(fn($st) => $st['name'], $t['subtopics'] ?? []);
        $topicText .= $t['id'] . ' | ' . $t['name'] . (!empty($subs) ? ' | ' . implode('; ', $subs) : '') . "\n";
    }
    $weightText = '';
    foreach ($editChap['weightageByExam'] ?? [] as $wk => $wv) {
        $weightText .= "{$wk}: {$wv}\n";
    }
    ?>
    <div class="admin-split">
      <div class="admin-field">
        <label for="chap-topics">Topics &amp; Subtopics (1 topic per line)</label>
        <textarea id="chap-topics" name="chap_topics" required placeholder="coulomb-law | Coulomb's Law &amp; Electric Field | Point Charges; Superposition"><?php echo se_h(trim($topicText)); ?></textarea>
        <small>Format per line: <code>topic-slug | Topic Name | Subtopic 1; Subtopic 2</code></small>
      </div>
      <div class="admin-field">
        <label for="chap-weightage">Exam Weightage (optional, 1 per line)</label>
        <textarea id="chap-weightage" name="chap_weightage" placeholder="jee-main: High (~6-8%)&#10;neet: Medium (~4-6%)"><?php echo se_h(trim($weightText)); ?></textarea>
        <small>Format: <code>exam-id: Weightage description</code></small>
      </div>
    </div>

    <div class="admin-field">
      <label for="chap-status">Syllabus Verification Status</label>
      <input type="text" id="chap-status" name="chap_status" value="<?php echo se_h($editChap['syllabusStatus'] ?? 'Verify against latest official syllabus'); ?>">
    </div>

    <button type="submit" class="btn btn--primary">Save Chapter &amp; Update Roadmaps</button>
    <?php if ($editChap): ?>
      <a href="/admin/taxonomy.php" class="btn btn--ghost">Cancel Edit</a>
    <?php endif; ?>
  </form>
</section>

<section class="admin-panel">
  <h2>Current Subjects &amp; Chapters</h2>
  <?php foreach ($tax['subjects'] ?? [] as $s): ?>
    <h3><?php echo se_h($s['name']); ?> (<code><?php echo se_h($s['code']); ?></code>)</h3>
    <div class="table-scroll">
      <table>
        <thead><tr><th>Chapter</th><th>Code</th><th>Exams</th><th>Topics</th><th>Actions</th></tr></thead>
        <tbody>
          <?php foreach ($s['chapters'] ?? [] as $ch): ?>
            <tr>
              <td><?php echo se_h($ch['name']); ?></td>
              <td><code><?php echo se_h($ch['code']); ?></code></td>
              <td><?php echo se_h(implode(', ', $ch['exams'] ?? [])); ?></td>
              <td><?php echo count($ch['topics'] ?? []); ?></td>
              <td class="actions-row">
                <a href="/admin/taxonomy.php?edit_subject=<?php echo urlencode($s['id']); ?>&edit_chapter=<?php echo urlencode($ch['id']); ?>" class="btn">Edit</a>
                <a href="/admin/notes.php?subject=<?php echo urlencode($s['id']); ?>&chapter=<?php echo urlencode($ch['id']); ?>" class="btn">Notes</a>
                <a href="/admin/questions.php?subject=<?php echo urlencode($s['id']); ?>&chapter=<?php echo urlencode($ch['id']); ?>" class="btn">Questions</a>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endforeach; ?>
</section>

<div class="admin-split">
  <section class="admin-panel">
    <h2>Add / Update Subject</h2>
    <form method="post" action="/admin/taxonomy.php">
      <?php echo se_csrf_field(); ?>
      <input type="hidden" name="action" value="save_subject">
      <div class="admin-field">
        <label for="subj-id">Subject Slug ID</label>
        <input type="text" id="subj-id" name="subj_id" placeholder="mathematics" pattern="[a-z0-9-]+" required>
      </div>
      <div class="admin-field">
        <label for="subj-code">3-Letter Code</label>
        <input type="text" id="subj-code" name="subj_code" placeholder="MAT" pattern="[A-Za-z]{3}" maxlength="3" required>
      </div>
      <div class="admin-field">
        <label for="subj-name">Name (English)</label>
        <input type="text" id="subj-name" name="subj_name" placeholder="Mathematics" required>
      </div>
      <div class="admin-field">
        <label for="subj-name-hi">Name (Hindi, optional)</label>
        <input type="text" id="subj-name-hi" name="subj_name_hi" placeholder="गणित">
      </div>
      <button type="submit" class="btn btn--secondary">Save Subject</button>
    </form>
  </section>

  <section class="admin-panel">
    <h2><?php echo $editExam ? 'Edit Exam: ' . se_h($editExam['name']) : 'Add / Update Exam'; ?></h2>
    <form method="post" action="/admin/taxonomy.php">
      <?php echo se_csrf_field(); ?>
      <input type="hidden" name="action" value="save_exam">
      <div class="admin-form-grid">
        <div class="admin-field">
          <label for="exam-id">Exam Slug ID</label>
          <input type="text" id="exam-id" name="exam_id" value="<?php echo se_h($editExam['id'] ?? ''); ?>" placeholder="jee-main" pattern="[a-z0-9-]+" required>
        </div>
        <div class="admin-field">
          <label for="exam-short">Short Label</label>
          <input type="text" id="exam-short" name="exam_short" value="<?php echo se_h($editExam['shortName'] ?? ''); ?>" placeholder="JEE Main" required>
        </div>
      </div>
      <div class="admin-field">
        <label for="exam-name">Full Exam Name</label>
        <input type="text" id="exam-name" name="exam_name" value="<?php echo se_h($editExam['name'] ?? ''); ?>" required>
      </div>
      <div class="admin-form-grid">
        <div class="admin-field">
          <label for="exam-family">Family</label>
          <select id="exam-family" name="exam_family">
            <?php foreach (['jee', 'neet', 'gate', 'csir-net', 'other'] as $fam): ?>
              <option value="<?php echo $fam; ?>" <?php if (($editExam['family'] ?? '') === $fam) echo 'selected'; ?>><?php echo strtoupper($fam); ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="admin-field">
          <label for="exam-dur">Duration (min)</label>
          <input type="number" id="exam-dur" name="duration_min" value="<?php echo (int)($editExamCfg['durationMinutes'] ?? 180); ?>" min="15" required>
        </div>
        <div class="admin-field">
          <label for="exam-marks">Total Marks</label>
          <input type="number" id="exam-marks" name="total_marks" value="<?php echo (int)($editExamCfg['totalMarks'] ?? 300); ?>" min="10" required>
        </div>
      </div>
      <div class="admin-field">
        <label for="exam-url">Official Portal URL</label>
        <input type="url" id="exam-url" name="exam_url" value="<?php echo se_h($editExam['sourceUrl'] ?? 'https://nta.ac.in/'); ?>" required>
      </div>
      <div class="admin-field">
        <label for="exam-status">Syllabus Verification Notice</label>
        <input type="text" id="exam-status" name="exam_status" value="<?php echo se_h($editExam['syllabusStatus'] ?? 'Verify against official information bulletin'); ?>" required>
      </div>
      <div class="admin-field">
        <label><input type="checkbox" name="virtual_calc" value="1" <?php if (!empty($editExamCfg['allowedTools']['virtualCalculator'])) echo 'checked'; ?>> Virtual Calculator Allowed</label>
      </div>
      <div class="admin-field">
        <label for="sections-json">Sections JSON (optional override)</label>
        <textarea id="sections-json" name="sections_json"><?php echo !empty($editExamCfg['sections']) ? se_h(json_encode($editExamCfg['sections'], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)) : ''; ?></textarea>
      </div>
      <button type="submit" class="btn btn--secondary">Save Exam</button>
    </form>

    <h3>Existing Exams</h3>
    <div class="actions-row">
      <?php foreach ($tax['exams'] ?? [] as $ex): ?>
        <a href="/admin/taxonomy.php?edit_exam=<?php echo urlencode($ex['id']); ?>" class="btn">Edit <?php echo se_h($ex['shortName']); ?></a>
      <?php endforeach; ?>
    </div>
  </section>
</div>
<?php se_admin_footer(); ?>
