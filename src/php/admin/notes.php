<?php
/**
 * Admin Chapter Notes Studio (/data/notes/{lang}/{subject}/{chapter}.json).
 * Features live KaTeX preview, shortcode snippet insertion, .md export, and draft preview.
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';
require_once __DIR__ . '/inc/data-ops.php';
require_once __DIR__ . '/inc/layout.php';

se_boot_admin(true);
$tax = se_load_taxonomy();

$lang = ($_GET['lang'] ?? $_POST['lang'] ?? 'en') === 'hi' ? 'hi' : 'en';
$subjectId = (string)($_GET['subject'] ?? $_POST['subject'] ?? ($tax['subjects'][0]['id'] ?? 'physics'));
$subjObj = se_find_subject($tax, $subjectId) ?? ($tax['subjects'][0] ?? null);
$subjectId = $subjObj['id'] ?? 'physics';

$chapterId = (string)($_GET['chapter'] ?? $_POST['chapter'] ?? ($subjObj['chapters'][0]['id'] ?? 'kinematics'));
$chapObj = se_find_chapter($tax, $subjectId, $chapterId) ?? ($subjObj['chapters'][0] ?? null);
$chapterId = $chapObj['id'] ?? 'kinematics';

$notePath = SE_DATA_DIR . "/notes/{$lang}/{$subjectId}/{$chapterId}.json";

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    se_verify_csrf();
    $postAction = (string)($_POST['action'] ?? 'save');

    try {
        $title = trim((string)($_POST['title'] ?? ''));
        $description = trim((string)($_POST['description'] ?? ''));
        $level = (string)($_POST['level'] ?? 'intermediate');
        $version = trim((string)($_POST['version'] ?? '1.0.0')) ?: '1.0.0';
        $author = trim((string)($_POST['author'] ?? 'Shivam')) ?: 'Shivam';
        $reviewer = trim((string)($_POST['reviewer'] ?? $author)) ?: $author;
        $lastReviewed = trim((string)($_POST['lastReviewed'] ?? gmdate('Y-m-d'))) ?: gmdate('Y-m-d');
        $status = ($_POST['status'] ?? 'draft') === 'published' ? 'published' : 'draft';
        $exams = array_values(array_filter((array)($_POST['exams'] ?? []), fn($v) => se_is_valid_slug((string)$v)));
        $prereqs = array_values(array_filter(array_map('trim', explode(',', (string)($_POST['prerequisites'] ?? '')))));
        $sources = array_values(array_filter(array_map('trim', preg_split('/\r?\n/', (string)($_POST['sources'] ?? '')) ?: [])));
        $bodyMarkdown = (string)($_POST['bodyMarkdown'] ?? '');

        if (strlen($title) < 3) throw new RuntimeException('Note title must be at least 3 characters.');
        if (strlen(trim($bodyMarkdown)) < 20) throw new RuntimeException('Note body cannot be empty.');
        if (empty($exams)) $exams = $chapObj['exams'] ?? ['jee-main'];

        if ($postAction === 'export_md') {
            $yamlExams = '';
            foreach ($exams as $ex) $yamlExams .= "  - {$ex}\n";
            $mdFile = "---\n"
                . 'title: "' . str_replace('"', '\"', $title) . "\"\n"
                . 'description: "' . str_replace('"', '\"', $description) . "\"\n"
                . "slug: \"{$chapterId}\"\n"
                . "exam:\n{$yamlExams}"
                . "subject: \"{$subjectId}\"\n"
                . "chapter: \"{$chapterId}\"\n"
                . "level: \"{$level}\"\n"
                . "language: \"{$lang}\"\n"
                . "lastReviewed: \"{$lastReviewed}\"\n"
                . "version: \"{$version}\"\n"
                . "author: \"{$author}\"\n"
                . "reviewer: \"{$reviewer}\"\n"
                . "practiceSetId: \"{$subjectId}/{$chapterId}\"\n"
                . "status: \"{$status}\"\n"
                . "---\n\n"
                . $bodyMarkdown . "\n";

            header('Content-Type: text/markdown; charset=utf-8');
            header("Content-Disposition: attachment; filename=\"{$chapterId}.md\"");
            echo $mdFile;
            exit;
        }

        $noteData = [
            'schemaVersion' => 1,
            'title' => $title,
            'description' => $description,
            'subject' => $subjectId,
            'chapter' => $chapterId,
            'language' => $lang,
            'exam' => $exams,
            'level' => in_array($level, ['foundation', 'intermediate', 'advanced'], true) ? $level : 'intermediate',
            'prerequisites' => $prereqs,
            'sources' => $sources,
            'version' => $version,
            'author' => $author,
            'reviewer' => $reviewer,
            'lastReviewed' => $lastReviewed,
            'status' => $status,
            'bodyMarkdown' => $bodyMarkdown,
            'updatedAt' => gmdate('c'),
        ];

        se_write_json_atomic($notePath, $noteData);
        se_flash_set('success', "Chapter note saved to /data/notes/{$lang}/{$subjectId}/{$chapterId}.json ({$status}).");
    } catch (Throwable $e) {
        se_flash_set('error', $e->getMessage());
    }

    header('Location: /admin/notes.php?lang=' . urlencode($lang) . '&subject=' . urlencode($subjectId) . '&chapter=' . urlencode($chapterId));
    exit;
}

$existing = se_read_json($notePath, []);
$defaultTitle = $existing['title'] ?? ($chapObj['name'] ?? 'Chapter Notes');
$defaultBody = $existing['bodyMarkdown'] ?? "## Learning Objectives\n- Understand core principles cleanly.\n\n## Core Concepts\nUse inline math like \$v = \\frac{dx}{dt}\$ or display blocks:\n\n\$\$F = ma\$\$\n\n{% formula \"Key Formula\" %}\n\$\$E = mc^2\$\$\n{% endformula %}\n\n{% example \"Worked Example 1\" %}\nSolve cleanly step-by-step.\n{% solution \"Show Solution\" %}\nStep 1: Substitute values carefully.\n{% endsolution %}\n{% endexample %}\n\n## Common Mistakes\n{% warning \"Watch Units & Signs\" %}\nAlways convert km/h into m/s before substituting.\n{% endwarning %}\n\n## Quick Revision\n- Review definitions and dimensional formulas.";

se_admin_header('Chapter Notes Studio', 'notes');
?>
<h1>Chapter Notes Studio</h1>

<section class="admin-panel">
  <form method="get" action="/admin/notes.php" class="actions-row" style="margin-bottom: var(--space-3);">
    <select name="lang" aria-label="Language">
      <option value="en" <?php if ($lang === 'en') echo 'selected'; ?>>English (EN)</option>
      <option value="hi" <?php if ($lang === 'hi') echo 'selected'; ?>>Hindi (HI)</option>
    </select>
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
    <button type="submit" class="btn">Load Note</button>
    <?php if (!empty($existing)): ?>
      <a href="/notes-viewer.php?lang=<?php echo urlencode($lang); ?>&subject=<?php echo urlencode($subjectId); ?>&chapter=<?php echo urlencode($chapterId); ?>&preview=1" target="_blank" class="btn btn--secondary">Preview Rendered Page</a>
    <?php endif; ?>
  </form>

  <form method="post" action="/admin/notes.php">
    <?php echo se_csrf_field(); ?>
    <input type="hidden" name="lang" value="<?php echo se_h($lang); ?>">
    <input type="hidden" name="subject" value="<?php echo se_h($subjectId); ?>">
    <input type="hidden" name="chapter" value="<?php echo se_h($chapterId); ?>">

    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="note-title">Title</label>
        <input type="text" id="note-title" name="title" value="<?php echo se_h($defaultTitle); ?>" required>
      </div>
      <div class="admin-field">
        <label for="note-level">Level</label>
        <select id="note-level" name="level">
          <?php foreach (['foundation', 'intermediate', 'advanced'] as $lvl): ?>
            <option value="<?php echo $lvl; ?>" <?php if (($existing['level'] ?? 'intermediate') === $lvl) echo 'selected'; ?>><?php echo ucfirst($lvl); ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="admin-field">
        <label for="note-status">Status</label>
        <select id="note-status" name="status">
          <option value="draft" <?php if (($existing['status'] ?? 'draft') === 'draft') echo 'selected'; ?>>Draft (Hidden in Live Site)</option>
          <option value="published" <?php if (($existing['status'] ?? '') === 'published') echo 'selected'; ?>>Published (Live Now)</option>
        </select>
      </div>
    </div>

    <div class="admin-field">
      <label for="note-desc">SEO Description</label>
      <input type="text" id="note-desc" name="description" value="<?php echo se_h($existing['description'] ?? ''); ?>" placeholder="Complete notes and worked examples...">
    </div>

    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="note-prereq">Prerequisites (comma separated)</label>
        <input type="text" id="note-prereq" name="prerequisites" value="<?php echo se_h(implode(', ', $existing['prerequisites'] ?? [])); ?>">
      </div>
      <div class="admin-field">
        <label for="note-ver">Version</label>
        <input type="text" id="note-ver" name="version" value="<?php echo se_h($existing['version'] ?? '1.0.0'); ?>">
      </div>
      <div class="admin-field">
        <label for="note-rev">Reviewer &amp; Date</label>
        <input type="text" id="note-rev" name="reviewer" value="<?php echo se_h($existing['reviewer'] ?? 'Shivam'); ?>">
      </div>
      <div class="admin-field">
        <label for="note-date">Last Reviewed</label>
        <input type="date" id="note-date" name="lastReviewed" value="<?php echo se_h($existing['lastReviewed'] ?? gmdate('Y-m-d')); ?>">
      </div>
    </div>

    <div class="admin-field">
      <label>Mapped Exams</label>
      <div class="admin-check-row">
        <?php $mapped = $existing['exam'] ?? ($chapObj['exams'] ?? []); ?>
        <?php foreach ($tax['exams'] ?? [] as $ex): ?>
          <label class="admin-check-pill">
            <input type="checkbox" name="exams[]" value="<?php echo se_h($ex['id']); ?>" <?php if (in_array($ex['id'], $mapped, true)) echo 'checked'; ?>>
            <span><?php echo se_h($ex['shortName']); ?></span>
          </label>
        <?php endforeach; ?>
      </div>
    </div>

    <div class="actions-row" style="margin: var(--space-2) 0;">
      <strong style="font-size: var(--text-xs);">Insert Callout:</strong>
      <button type="button" class="btn" onclick="seInsertSnippet('note')">+ Note</button>
      <button type="button" class="btn" onclick="seInsertSnippet('formula')">+ Formula</button>
      <button type="button" class="btn" onclick="seInsertSnippet('example')">+ Example + Solution</button>
      <button type="button" class="btn" onclick="seInsertSnippet('warning')">+ Mistake Warning</button>
      <button type="button" class="btn" onclick="seInsertSnippet('trick')">+ Exam Trick</button>
    </div>

    <div class="admin-split">
      <div class="admin-field">
        <label for="note-body">Markdown + LaTeX Source</label>
        <textarea id="note-body" name="bodyMarkdown" rows="18" data-admin-math-src="note-math-preview" required><?php echo se_h($defaultBody); ?></textarea>
      </div>
      <div class="admin-field">
        <label>Live KaTeX Math Preview</label>
        <div id="note-math-preview" class="admin-preview-box"></div>
      </div>
    </div>

    <div class="admin-field">
      <label for="note-sources">Original Reference Sources (1 per line)</label>
      <textarea id="note-sources" name="sources" style="min-height: 70px;"><?php echo se_h(implode("\n", $existing['sources'] ?? [])); ?></textarea>
    </div>

    <div class="actions-row">
      <button type="submit" name="action" value="save" class="btn btn--primary">Save Note to Server</button>
      <button type="submit" name="action" value="export_md" class="btn btn--secondary">Download as .md File</button>
    </div>
  </form>
</section>

<script>
function seInsertSnippet(kind) {
  var ta = document.getElementById('note-body');
  if (!ta) return;
  var map = {
    note: '\n{% note "Key Concept" %}\nExplain clearly in simple terms.\n{% endnote %}\n',
    formula: '\n{% formula "Important Formula" %}\n$$\nx = ut + \\frac{1}{2}at^2\n$$\n{% endformula %}\n',
    warning: '\n{% warning "Common Mistake" %}\nWatch units and sign conventions carefully.\n{% endwarning %}\n',
    trick: '\n{% trick "Exam Shortcut" %}\nCheck limiting cases or dimensions first.\n{% endtrick %}\n',
    example: '\n{% example "Worked Example" %}\nProblem statement with $x = 2$.\n{% solution "Show Solution" %}\nStep 1: Apply formula directly.\n{% endsolution %}\n{% endexample %}\n'
  };
  var snip = map[kind] || '';
  var start = ta.selectionStart || ta.value.length;
  ta.value = ta.value.slice(0, start) + snip + ta.value.slice(ta.selectionEnd || start);
  ta.dispatchEvent(new Event('input'));
  ta.focus();
}
</script>
<?php se_admin_footer(true); ?>
