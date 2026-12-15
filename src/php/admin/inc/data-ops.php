<?php
/**
 * Domain data, schema validation, manifest rebuilding, CSV import,
 * SVG sanitization, and Markdown/shortcode rendering helpers.
 */
declare(strict_types=1);

const SE_QUESTION_TYPES = [
    'mcq_single',
    'mcq_multi',
    'integer',
    'numerical',
    'nat',
    'msq',
    'assertion_reason',
    'match',
    'paragraph',
    'true_false',
    'fill_blank',
];

const SE_OPTION_TYPES = [
    'mcq_single',
    'mcq_multi',
    'msq',
    'assertion_reason',
    'match',
    'true_false',
];

function se_walk_files(string $dir, string $ext): array {
    if (!is_dir($dir)) return [];
    $out = [];
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS)
    );
    foreach ($it as $file) {
        if ($file->isFile() && str_ends_with($file->getFilename(), $ext)) {
            $out[] = $file->getPathname();
        }
    }
    sort($out);
    return $out;
}

function se_load_taxonomy(): array {
    return se_read_json(SE_DATA_DIR . '/taxonomy.json', [
        'schemaVersion' => 1,
        'lastVerified' => gmdate('Y-m-d'),
        'verificationNote' => 'Verify against official exam notifications.',
        'exams' => [],
        'subjects' => [],
    ]);
}

function se_save_taxonomy(array $tax): int {
    if (($tax['schemaVersion'] ?? 0) !== 1) {
        $tax['schemaVersion'] = 1;
    }
    if (empty($tax['lastVerified'])) {
        $tax['lastVerified'] = gmdate('Y-m-d');
    }
    if (empty($tax['verificationNote']) || strlen((string)$tax['verificationNote']) < 10) {
        throw new RuntimeException('verificationNote must be at least 10 characters.');
    }
    if (empty($tax['exams']) || empty($tax['subjects'])) {
        throw new RuntimeException('Taxonomy must contain at least one exam and one subject.');
    }

    foreach ($tax['exams'] as $ex) {
        if (!se_is_valid_slug((string)($ex['id'] ?? ''))) {
            throw new RuntimeException('Invalid exam id: ' . (string)($ex['id'] ?? ''));
        }
    }
    foreach ($tax['subjects'] as $subj) {
        if (!se_is_valid_slug((string)($subj['id'] ?? ''))) {
            throw new RuntimeException('Invalid subject id: ' . (string)($subj['id'] ?? ''));
        }
        if (!se_is_valid_code((string)($subj['code'] ?? ''))) {
            throw new RuntimeException('Subject code must be 3 uppercase letters: ' . (string)($subj['code'] ?? ''));
        }
        foreach ($subj['chapters'] ?? [] as $ch) {
            if (!se_is_valid_slug((string)($ch['id'] ?? ''))) {
                throw new RuntimeException('Invalid chapter id: ' . (string)($ch['id'] ?? ''));
            }
            if (!se_is_valid_code((string)($ch['code'] ?? ''))) {
                throw new RuntimeException('Chapter code must be 3 uppercase letters: ' . (string)($ch['code'] ?? ''));
            }
            if (empty($ch['topics'])) {
                throw new RuntimeException('Chapter "' . $ch['id'] . '" must contain at least 1 topic.');
            }
        }
    }

    return se_write_json_atomic(SE_DATA_DIR . '/taxonomy.json', $tax);
}

function se_find_subject(array $tax, string $subjectId): ?array {
    foreach ($tax['subjects'] ?? [] as $subj) {
        if (($subj['id'] ?? '') === $subjectId) return $subj;
    }
    return null;
}

function se_find_chapter(array $tax, string $subjectId, string $chapterId): ?array {
    $subj = se_find_subject($tax, $subjectId);
    if (!$subj) return null;
    foreach ($subj['chapters'] ?? [] as $ch) {
        if (($ch['id'] ?? '') === $chapterId) return $ch;
    }
    return null;
}

function se_find_exam(array $tax, string $examId): ?array {
    foreach ($tax['exams'] ?? [] as $ex) {
        if (($ex['id'] ?? '') === $examId) return $ex;
    }
    return null;
}

function se_generate_next_id(string $subjectId, string $chapterId): string {
    $tax = se_load_taxonomy();
    $subj = se_find_subject($tax, $subjectId);
    if (!$subj) throw new RuntimeException("Unknown subject '$subjectId'.");
    $ch = se_find_chapter($tax, $subjectId, $chapterId);
    if (!$ch) throw new RuntimeException("Unknown chapter '$chapterId' under '$subjectId'.");

    $prefix = $subj['code'] . '-' . $ch['code'] . '-';
    $maxSeq = 0;

    foreach (se_walk_files(SE_DATA_DIR . '/questions', '.json') as $qf) {
        $bundle = se_read_json($qf);
        foreach ($bundle['questions'] ?? [] as $q) {
            $id = (string)($q['id'] ?? '');
            if (str_starts_with($id, $prefix)) {
                $seq = (int)substr($id, strlen($prefix));
                if ($seq > $maxSeq) $maxSeq = $seq;
            }
        }
    }

    foreach (se_walk_files(SE_DATA_DIR . '/solutions', '.json') as $sf) {
        $bundle = se_read_json($sf);
        foreach (array_keys($bundle['solutions'] ?? []) as $id) {
            $idStr = (string)$id;
            if (str_starts_with($idStr, $prefix)) {
                $seq = (int)substr($idStr, strlen($prefix));
                if ($seq > $maxSeq) $maxSeq = $seq;
            }
        }
    }

    return $prefix . str_pad((string)($maxSeq + 1), 6, '0', STR_PAD_LEFT);
}

function se_rebuild_manifest(): array {
    $qFiles = se_walk_files(SE_DATA_DIR . '/questions', '.json');
    $manifest = [
        'schemaVersion' => 1,
        'generatedAt' => gmdate('c'),
        'totals' => [
            'questions' => 0,
            'published' => 0,
            'byExam' => [],
            'bySubject' => [],
            'byChapter' => [],
            'byDifficulty' => [],
            'byType' => [],
        ],
        'chapters' => [],
    ];

    $inc = function (&$map, string $k): void {
        $map[$k] = (int)($map[$k] ?? 0) + 1;
    };

    foreach ($qFiles as $qf) {
        $bundle = se_read_json($qf);
        $subject = (string)($bundle['subject'] ?? '');
        $chapter = (string)($bundle['chapter'] ?? '');
        if ($subject === '' || $chapter === '') continue;

        $questions = $bundle['questions'] ?? [];
        $solFile = SE_DATA_DIR . "/solutions/{$subject}/{$chapter}.json";
        $hasSol = is_file($solFile);

        $published = array_values(array_filter($questions, fn($q) => ($q['status'] ?? '') === 'published'));
        $manifest['totals']['questions'] += count($questions);
        $manifest['totals']['published'] += count($published);

        foreach ($published as $q) {
            $inc($manifest['totals']['bySubject'], (string)$q['subject']);
            $inc($manifest['totals']['byChapter'], $q['subject'] . '/' . $q['chapter']);
            $inc($manifest['totals']['byDifficulty'], (string)$q['difficulty']);
            $inc($manifest['totals']['byType'], (string)$q['type']);
            foreach ($q['exams'] ?? [] as $examId) {
                $inc($manifest['totals']['byExam'], (string)$examId);
            }
        }

        // Convert empty PHP arrays inside totals maps to stdClass so JSON encodes {} when empty
        $manifest['chapters'][] = [
            'subject' => $subject,
            'chapter' => $chapter,
            'questionFile' => "/data/questions/{$subject}/{$chapter}.json",
            'solutionFile' => $hasSol ? "/data/solutions/{$subject}/{$chapter}.json" : null,
            'questionCount' => count($published),
            'totalCount' => count($questions),
            'questionBytes' => (int)filesize($qf),
            'solutionBytes' => $hasSol ? (int)filesize($solFile) : 0,
            'questionHash' => substr((string)hash_file('sha256', $qf), 0, 12),
            'solutionHash' => $hasSol ? substr((string)hash_file('sha256', $solFile), 0, 12) : null,
        ];
    }

    foreach (['byExam', 'bySubject', 'byChapter', 'byDifficulty', 'byType'] as $mapKey) {
        if (empty($manifest['totals'][$mapKey])) {
            $manifest['totals'][$mapKey] = new stdClass();
        }
    }

    se_write_json_atomic(SE_DATA_DIR . '/manifest.json', $manifest);
    return $manifest;
}

function se_validate_question_pair(array $q, array $sol, array $tax): array {
    $errors = [];
    $id = (string)($q['id'] ?? '');
    if (!preg_match('/^[A-Z]{3}-[A-Z]{3}-\d{6}$/', $id)) {
        $errors[] = "Question ID '$id' must match {SUBJ}-{CHAP}-000001.";
    }
    if (($sol['id'] ?? '') !== $id) {
        $errors[] = "Solution ID must match Question ID '$id'.";
    }
    if (!in_array((string)($q['type'] ?? ''), SE_QUESTION_TYPES, true)) {
        $errors[] = 'Unsupported question type.';
    }
    $subj = (string)($q['subject'] ?? '');
    $chap = (string)($q['chapter'] ?? '');
    if (!se_find_chapter($tax, $subj, $chap)) {
        $errors[] = "Unknown subject/chapter '{$subj}/{$chap}' in taxonomy.";
    }
    if (empty($q['exams']) || !is_array($q['exams'])) {
        $errors[] = 'At least one exam must be selected.';
    }
    if (empty($q['topics']) || !is_array($q['topics'])) {
        $errors[] = 'At least one topic must be selected.';
    }
    $diff = (int)($q['difficulty'] ?? 0);
    if ($diff < 1 || $diff > 5) {
        $errors[] = 'Difficulty must be between 1 and 5.';
    }
    $timeSec = (int)($q['timeSeconds'] ?? 0);
    if ($timeSec < 10 || $timeSec > 1800) {
        $errors[] = 'Recommended time must be 10–1800 seconds.';
    }
    if (empty($q['conceptsTested'])) {
        $errors[] = 'Provide at least one concept tested.';
    }

    $stmtEn = trim((string)($q['language']['en']['statement'] ?? ''));
    if (strlen($stmtEn) < 5) {
        $errors[] = 'English question statement must be at least 5 characters.';
    }
    $solEn = trim((string)($sol['solution']['en'] ?? ''));
    if (strlen($solEn) < 10) {
        $errors[] = 'English solution explanation must be at least 10 characters.';
    }

    $srcKind = (string)($q['source']['kind'] ?? 'original');
    $cr = (string)($q['source']['copyrightReview'] ?? 'pending');
    $status = (string)($q['status'] ?? 'draft');
    if ($status === 'published' && $srcKind !== 'original' && $cr !== 'cleared') {
        $errors[] = 'Published PYQ or adapted questions require copyrightReview = cleared.';
    }
    if ($status === 'deprecated' && empty($q['deprecationReason'])) {
        $errors[] = 'Deprecated questions require a deprecationReason.';
    }

    $ans = $sol['answer'] ?? [];
    if (in_array((string)($q['type'] ?? ''), SE_OPTION_TYPES, true)) {
        $opts = $q['language']['en']['options'] ?? [];
        if (count($opts) < 2) {
            $errors[] = 'Option-based questions require at least 2 options.';
        } else {
            $optIds = array_map(fn($o) => (string)$o['id'], $opts);
            $correct = $ans['correct'] ?? [];
            if (empty($correct)) {
                $errors[] = 'Select at least one correct option ID.';
            } else {
                foreach ($correct as $c) {
                    if (!in_array((string)$c, $optIds, true)) {
                        $errors[] = "Correct option '$c' does not exist in options.";
                    }
                }
            }
        }
    } else {
        $hasCorrect = !empty($ans['correct']);
        $hasValue = isset($ans['value']) && is_numeric($ans['value']);
        $hasRange = isset($ans['range']) && is_array($ans['range']) && count($ans['range']) === 2;
        if (!$hasCorrect && !$hasValue && !$hasRange) {
            $errors[] = 'Answer must specify correct values, numeric value+tolerance, or numeric range.';
        }
    }

    return $errors;
}

function se_ensure_chapter_bundles(string $subjectId, string $chapterId): void {
    $qPath = SE_DATA_DIR . "/questions/{$subjectId}/{$chapterId}.json";
    $sPath = SE_DATA_DIR . "/solutions/{$subjectId}/{$chapterId}.json";
    if (!is_file($qPath)) {
        se_write_json_atomic($qPath, [
            'schemaVersion' => 1,
            'subject' => $subjectId,
            'chapter' => $chapterId,
            'questions' => [],
        ]);
    }
    if (!is_file($sPath)) {
        se_write_json_atomic($sPath, [
            'schemaVersion' => 1,
            'subject' => $subjectId,
            'chapter' => $chapterId,
            'solutions' => new stdClass(),
        ]);
    }
}

function se_split_pipe(?string $raw): array {
    if ($raw === null || trim($raw) === '') return [];
    return array_values(array_filter(array_map('trim', explode('|', $raw)), fn($s) => $s !== ''));
}

function se_import_csv_rows(string $csvText, bool $autoId, bool $dryRun): array {
    $tax = se_load_taxonomy();
    $fh = fopen('php://temp', 'r+');
    if ($fh === false) throw new RuntimeException('Unable to open temp stream.');
    fwrite($fh, $csvText);
    rewind($fh);

    $headers = fgetcsv($fh);
    if (!$headers) {
        fclose($fh);
        throw new RuntimeException('CSV file appears empty.');
    }
    $headers = array_map(fn($h) => trim((string)$h), $headers);
    if (isset($headers[0])) {
        $headers[0] = preg_replace('/^\xEF\xBB\xBF/', '', $headers[0]);
    }

    $rows = [];
    while (($cols = fgetcsv($fh)) !== false) {
        if (count($cols) === 1 && trim((string)$cols[0]) === '') continue;
        $row = [];
        foreach ($headers as $idx => $key) {
            if ($key !== '') {
                $row[$key] = trim((string)($cols[$idx] ?? ''));
            }
        }
        if (array_filter($row, fn($v) => $v !== '')) {
            $rows[] = $row;
        }
    }
    fclose($fh);

    if (empty($rows)) throw new RuntimeException('No non-empty question rows found in CSV.');

    $today = gmdate('Y-m-d');
    $seqCache = [];
    $nextIdFor = function (string $subj, string $chap) use (&$seqCache): string {
        $k = "{$subj}/{$chap}";
        if (!isset($seqCache[$k])) {
            $first = se_generate_next_id($subj, $chap);
            $seqCache[$k] = [
                'prefix' => substr($first, 0, 8),
                'num' => (int)substr($first, 8),
            ];
        }
        $id = $seqCache[$k]['prefix'] . str_pad((string)$seqCache[$k]['num'], 6, '0', STR_PAD_LEFT);
        $seqCache[$k]['num']++;
        return $id;
    };

    $grouped = [];
    $previewRows = [];
    $allErrors = [];

    foreach ($rows as $index => $row) {
        $rowNum = $index + 2;
        $subj = $row['subject'] ?? '';
        $chap = $row['chapter'] ?? '';
        if (!se_find_chapter($tax, $subj, $chap)) {
            $allErrors[] = "Row {$rowNum}: Unknown subject/chapter '{$subj}/{$chap}'. Add chapter in Taxonomy first.";
            continue;
        }

        $id = ($row['id'] ?? '') !== '' ? $row['id'] : ($autoId ? $nextIdFor($subj, $chap) : '');
        if ($id === '') {
            $allErrors[] = "Row {$rowNum}: Missing ID and Auto-ID disabled.";
            continue;
        }

        $k = "{$subj}/{$chap}";
        if (!isset($grouped[$k])) {
            $qPath = SE_DATA_DIR . "/questions/{$subj}/{$chap}.json";
            $sPath = SE_DATA_DIR . "/solutions/{$subj}/{$chap}.json";
            $qJson = se_read_json($qPath, ['schemaVersion' => 1, 'subject' => $subj, 'chapter' => $chap, 'questions' => []]);
            $sJson = se_read_json($sPath, ['schemaVersion' => 1, 'subject' => $subj, 'chapter' => $chap, 'solutions' => []]);
            $grouped[$k] = [
                'subject' => $subj,
                'chapter' => $chap,
                'questions' => $qJson['questions'] ?? [],
                'solutions' => is_array($sJson['solutions'] ?? null) ? $sJson['solutions'] : [],
            ];
        }

        $buildOpts = function (string $suffix) use ($row): array {
            $opts = [];
            foreach (['A', 'B', 'C', 'D'] as $letter) {
                $val = $row["option{$letter}{$suffix}"] ?? '';
                if ($val !== '') $opts[] = ['id' => $letter, 'text' => $val];
            }
            if ($suffix === '' && ($row['type'] ?? '') === 'true_false' && empty($opts)) {
                $opts = [['id' => 'TRUE', 'text' => 'True'], ['id' => 'FALSE', 'text' => 'False']];
            }
            return $opts;
        };

        $enOpts = $buildOpts('');
        $hiOpts = $buildOpts('Hi');
        $lang = [
            'en' => array_filter([
                'statement' => $row['statementEn'] ?? '',
                'paragraphText' => ($row['paragraphTextEn'] ?? '') !== '' ? $row['paragraphTextEn'] : null,
                'assertion' => ($row['assertionEn'] ?? '') !== '' ? $row['assertionEn'] : null,
                'reason' => ($row['reasonEn'] ?? '') !== '' ? $row['reasonEn'] : null,
                'options' => !empty($enOpts) ? $enOpts : null,
            ], fn($v) => $v !== null),
        ];
        if (($row['statementHi'] ?? '') !== '') {
            $lang['hi'] = array_filter([
                'statement' => $row['statementHi'],
                'options' => !empty($hiOpts) ? $hiOpts : null,
            ], fn($v) => $v !== null);
        }

        $exams = se_split_pipe($row['exams'] ?? '');
        $source = [
            'kind' => ($row['sourceKind'] ?? '') !== '' ? $row['sourceKind'] : 'original',
            'copyrightReview' => ($row['copyrightReview'] ?? '') !== '' ? $row['copyrightReview'] : 'pending',
        ];
        if (($row['sourceExam'] ?? '') !== '') $source['exam'] = $row['sourceExam'];
        if (($row['sourceYear'] ?? '') !== '') $source['year'] = (int)$row['sourceYear'];
        if (($row['sourceShift'] ?? '') !== '') $source['shift'] = $row['sourceShift'];

        $questionObj = [
            'id' => $id,
            'schemaVersion' => 1,
            'type' => $row['type'] ?? 'mcq_single',
            'exams' => $exams,
            'subject' => $subj,
            'chapter' => $chap,
            'topics' => se_split_pipe($row['topics'] ?? ''),
            'difficulty' => (int)(($row['difficulty'] ?? '') !== '' ? $row['difficulty'] : 2),
            'source' => $source,
            'language' => $lang,
            'paragraphId' => ($row['paragraphId'] ?? '') !== '' ? $row['paragraphId'] : null,
            'marking' => ['ref' => ($row['markingRef'] ?? '') !== '' ? $row['markingRef'] : ($exams[0] ?? 'jee-main')],
            'timeSeconds' => (int)(($row['timeSeconds'] ?? '') !== '' ? $row['timeSeconds'] : 90),
            'conceptsTested' => se_split_pipe($row['conceptsTested'] ?? ''),
            'images' => ($row['imageSrc'] ?? '') !== '' ? [['src' => $row['imageSrc'], 'alt' => $row['imageAlt'] ?? '']] : [],
            'status' => ($row['status'] ?? '') !== '' ? $row['status'] : 'draft',
            'createdAt' => ($row['createdAt'] ?? '') !== '' ? $row['createdAt'] : $today,
            'updatedAt' => $today,
            'reviewedBy' => ($row['reviewedBy'] ?? '') !== '' ? $row['reviewedBy'] : 'Pending Review',
        ];

        // Parse answer
        $ans = [];
        if (($row['answerRange'] ?? '') !== '') {
            $bounds = array_map('trim', explode(':', $row['answerRange']));
            if (count($bounds) === 2) {
                $ans = ['range' => [(float)$bounds[0], (float)$bounds[1]]];
            }
        } elseif (($row['answerValue'] ?? '') !== '') {
            $ans = [
                'value' => (float)$row['answerValue'],
                'tolerance' => (float)(($row['answerTolerance'] ?? '') !== '' ? $row['answerTolerance'] : 0),
            ];
            if (($row['answerUnit'] ?? '') !== '') $ans['unit'] = $row['answerUnit'];
        } else {
            $ans = ['correct' => se_split_pipe($row['correctAnswer'] ?? '')];
        }

        $solBlock = ['en' => $row['solutionEn'] ?? ''];
        if (($row['solutionHi'] ?? '') !== '') $solBlock['hi'] = $row['solutionHi'];

        $solutionObj = [
            'id' => $id,
            'answer' => $ans,
            'solution' => $solBlock,
            'hints' => se_split_pipe($row['hints'] ?? ''),
            'commonMistake' => $row['commonMistake'] ?? '',
            'videoSolution' => null,
        ];

        $rowErrors = se_validate_question_pair($questionObj, $solutionObj, $tax);
        if (!empty($rowErrors)) {
            foreach ($rowErrors as $e) $allErrors[] = "Row {$rowNum} ({$id}): {$e}";
        } else {
            $foundIdx = -1;
            foreach ($grouped[$k]['questions'] as $qi => $existingQ) {
                if (($existingQ['id'] ?? '') === $id) {
                    $foundIdx = $qi;
                    break;
                }
            }
            if ($foundIdx !== -1) $grouped[$k]['questions'][$foundIdx] = $questionObj;
            else $grouped[$k]['questions'][] = $questionObj;
            $grouped[$k]['solutions'][$id] = $solutionObj;

            $previewRows[] = [
                'row' => $rowNum,
                'id' => $id,
                'chapter' => $k,
                'type' => $questionObj['type'],
                'status' => $questionObj['status'],
            ];
        }
    }

    if (!$dryRun && empty($allErrors)) {
        foreach ($grouped as $k => $bucket) {
            se_write_json_atomic(
                SE_DATA_DIR . "/questions/{$bucket['subject']}/{$bucket['chapter']}.json",
                ['schemaVersion' => 1, 'subject' => $bucket['subject'], 'chapter' => $bucket['chapter'], 'questions' => $bucket['questions']]
            );
            se_write_json_atomic(
                SE_DATA_DIR . "/solutions/{$bucket['subject']}/{$bucket['chapter']}.json",
                ['schemaVersion' => 1, 'subject' => $bucket['subject'], 'chapter' => $bucket['chapter'], 'solutions' => $bucket['solutions']]
            );
        }
        se_rebuild_manifest();
    }

    return [
        'rowsTotal' => count($rows),
        'validCount' => count($previewRows),
        'preview' => $previewRows,
        'errors' => $allErrors,
    ];
}

function se_sanitize_svg(string $svg): string {
    if (!class_exists('DOMDocument')) {
        // Basic regex fallback if ext-dom is disabled
        if (preg_match('/<\s*(script|foreignObject|iframe|object|embed)\b|on[a-z]+\s*=|javascript\s*:/i', $svg)) {
            throw new RuntimeException('SVG contains disallowed scripting elements or attributes.');
        }
        return $svg;
    }

    $dom = new DOMDocument();
    $prev = libxml_use_internal_errors(true);
    $ok = $dom->loadXML($svg, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
    libxml_clear_errors();
    libxml_use_internal_errors($prev);

    if (!$ok || !$dom->documentElement || strtolower($dom->documentElement->nodeName) !== 'svg') {
        throw new RuntimeException('Invalid SVG XML document.');
    }

    $xpath = new DOMXPath($dom);
    foreach ($xpath->query('//*') ?: [] as $node) {
        $name = strtolower($node->nodeName);
        if (in_array($name, ['script', 'foreignobject', 'iframe', 'object', 'embed', 'applet'], true)) {
            $node->parentNode?->removeChild($node);
            continue;
        }
        if ($node->hasAttributes()) {
            $toRemove = [];
            foreach ($node->attributes as $attr) {
                $aName = strtolower($attr->nodeName);
                $aVal = trim((string)$attr->nodeValue);
                if (str_starts_with($aName, 'on')) {
                    $toRemove[] = $attr->nodeName;
                } elseif (in_array($aName, ['href', 'xlink:href', 'src'], true) && preg_match('/^\s*(javascript|vbscript|data:text\/html)/i', $aVal)) {
                    $toRemove[] = $attr->nodeName;
                }
            }
            foreach ($toRemove as $r) $node->removeAttribute($r);
        }
    }

    return (string)$dom->saveXML($dom->documentElement);
}

function se_handle_image_upload(array $file, string $folder): string {
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        throw new RuntimeException('Upload failed with code ' . (int)($file['error'] ?? -1));
    }
    $maxBytes = (int)(se_config()['max_image_bytes'] ?? 2097152);
    if ((int)$file['size'] > $maxBytes || (int)$file['size'] <= 0) {
        throw new RuntimeException('File size must be between 1 byte and ' . round($maxBytes / 1048576, 1) . ' MB.');
    }

    $sub = $folder === 'notes' ? 'notes' : 'q';
    $origName = basename((string)($file['name'] ?? 'diagram'));
    $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
    $allowedExts = ['svg', 'png', 'jpg', 'jpeg', 'webp'];
    if (!in_array($ext, $allowedExts, true)) {
        throw new RuntimeException('Allowed formats: SVG, PNG, JPG, WEBP.');
    }

    $base = preg_replace('/[^a-zA-Z0-9_-]+/', '-', pathinfo($origName, PATHINFO_FILENAME));
    $base = trim((string)$base, '-');
    if ($base === '') $base = 'figure-' . date('YmdHis');
    $targetName = $base . '.' . $ext;
    $targetDir = SE_IMG_DIR . '/' . $sub;
    se_ensure_dir($targetDir);
    $destPath = $targetDir . '/' . $targetName;

    $tmp = (string)$file['tmp_name'];
    if ($ext === 'svg') {
        $raw = (string)file_get_contents($tmp);
        $clean = se_sanitize_svg($raw);
        if (@file_put_contents($destPath, $clean, LOCK_EX) === false) {
            throw new RuntimeException('Failed to write sanitized SVG file.');
        }
    } else {
        $finfo = function_exists('finfo_open') ? finfo_open(FILEINFO_MIME_TYPE) : false;
        $mime = $finfo ? (string)finfo_file($finfo, $tmp) : '';
        if ($finfo) finfo_close($finfo);
        $allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
        if ($mime !== '' && !in_array($mime, $allowedMimes, true)) {
            throw new RuntimeException('Detected MIME type "' . $mime . '" does not match allowed image format.');
        }
        if (@getimagesize($tmp) === false) {
            throw new RuntimeException('Uploaded file is not a valid raster image.');
        }
        if (!@move_uploaded_file($tmp, $destPath)) {
            if (!@copy($tmp, $destPath)) {
                throw new RuntimeException('Unable to move uploaded image file.');
            }
        }
    }

    return "/img/{$sub}/{$targetName}";
}

function se_slugify_heading(string $text): string {
    $t = trim(strtolower(str_replace('&', '', strip_tags($text))));
    $t = (string)preg_replace('/[^\p{L}\p{N}]+/u', '-', $t);
    return trim($t, '-') ?: 'section';
}

function se_render_inline_markdown(string $raw): string {
    // Preserve math segments before HTML escaping
    $mathTokens = [];
    $protected = preg_replace_callback('/(?<!\\\\)\$([^$\n]+?)(?<!\\\\)\$/', function ($m) use (&$mathTokens) {
        $idx = count($mathTokens);
        $mathTokens[] = $m[0];
        return "%%SEMATH{$idx}%%";
    }, $raw);

    // Protect inline code
    $codeTokens = [];
    $protected = preg_replace_callback('/`([^`]+)`/', function ($m) use (&$codeTokens) {
        $idx = count($codeTokens);
        $codeTokens[] = '<code>' . se_h($m[1]) . '</code>';
        return "%%SECODE{$idx}%%";
    }, (string)$protected);

    $html = se_h($protected);

    // Images ![alt](url)
    $html = (string)preg_replace_callback('/!\[([^\]]*)\]\(([^)\s]+)\)/', function ($m) {
        $url = html_entity_decode($m[2], ENT_QUOTES, 'UTF-8');
        if (!preg_match('/^(https?:\/\/|\/img\/)/i', $url)) return se_h($m[0]);
        return '<img src="' . se_h($url) . '" alt="' . se_h($m[1]) . '" loading="lazy">';
    }, $html);

    // Links [text](url)
    $html = (string)preg_replace_callback('/\[([^\]]+)\]\(([^)\s]+)\)/', function ($m) {
        $url = html_entity_decode($m[2], ENT_QUOTES, 'UTF-8');
        if (!preg_match('/^(https?:\/\/|\/|#)/i', $url)) return se_h($m[1]);
        $extra = str_starts_with($url, 'http') ? ' rel="noopener noreferrer"' : '';
        return '<a href="' . se_h($url) . '"' . $extra . '>' . $m[1] . '</a>';
    }, $html);

    $html = (string)preg_replace('/\*\*(.+?)\*\*/s', '<strong>$1</strong>', $html);
    $html = (string)preg_replace('/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/s', '<em>$1</em>', $html);

    foreach ($codeTokens as $i => $tok) {
        $html = str_replace("%%SECODE{$i}%%", $tok, $html);
    }
    foreach ($mathTokens as $i => $tok) {
        $html = str_replace("%%SEMATH{$i}%%", se_h($tok), $html);
    }
    return $html;
}

/**
 * Renders structured chapter notes Markdown + Eleventy shortcodes to accessible HTML
 * and collects heading anchors for the Table of Contents.
 */
function se_render_note_html(string $markdown, array &$toc = []): string {
    $toc = [];
    $placeholders = [];

    $putBlock = function (string $htmlBlock) use (&$placeholders): string {
        $id = count($placeholders);
        $placeholders[] = $htmlBlock;
        return "\n\n@@SEBLOCK{$id}@@\n\n";
    };

    $text = str_replace(["\r\n", "\r"], "\n", $markdown);

    // 1. Expand {% solution "..." %} ... {% endsolution %} first (can live inside example)
    $text = (string)preg_replace_callback(
        '/\{%\s*solution(?:\s+"([^"]*)")?\s*%\}([\s\S]*?)\{%\s*endsolution\s*%\}/',
        function ($m) use (&$putBlock, &$toc) {
            $label = trim((string)($m[1] ?? '')) ?: 'Show Solution';
            $nestedToc = [];
            $inner = se_render_note_html($m[2], $nestedToc);
            return $putBlock(
                '<details class="collapsible-solution"><summary>' . se_h($label) .
                '</summary><div class="collapsible-solution__body">' . $inner . '</div></details>'
            );
        },
        $text
    );

    // 2. Expand callouts: {% note|warning|formula|trick|definition|theorem|example "Title" %}
    $calloutMap = [
        'note' => ['Note', 'note'],
        'warning' => ['Common Mistake / Warning', 'note'],
        'formula' => ['Key Formula', 'region'],
        'trick' => ['Exam Trick', 'note'],
        'definition' => ['Definition', 'note'],
        'theorem' => ['Theorem', 'region'],
        'example' => ['Worked Example', 'region'],
    ];
    $text = (string)preg_replace_callback(
        '/\{%\s*(note|warning|formula|trick|definition|theorem|example)(?:\s+"([^"]*)")?\s*%\}([\s\S]*?)\{%\s*end\1\s*%\}/',
        function ($m) use ($calloutMap, &$putBlock) {
            $type = $m[1];
            [$defaultLabel, $role] = $calloutMap[$type];
            $title = trim((string)($m[2] ?? '')) ?: $defaultLabel;
            $nestedToc = [];
            $inner = se_render_note_html($m[3], $nestedToc);
            return $putBlock(
                '<aside class="callout callout--' . se_h($type) . '" role="' . se_h($role) . '" aria-label="' . se_h($title) . '">' .
                '<p class="callout__title">' . se_h($title) . '</p><div class="callout__body">' . $inner . '</div></aside>'
            );
        },
        $text
    );

    // 3. Protect fenced code blocks & $$...$$ display math blocks
    $text = (string)preg_replace_callback('/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/', function ($m) use (&$putBlock) {
        return $putBlock('<pre><code>' . se_h($m[2]) . '</code></pre>');
    }, $text);

    $text = (string)preg_replace_callback('/\$\$([\s\S]+?)\$\$/', function ($m) use (&$putBlock) {
        return $putBlock('<div class="math-scroll" role="region" aria-label="Equation">$$' . se_h(trim($m[1])) . '$$</div>');
    }, $text);

    // Preserve pre-computed block tokens inside paragraph loop too
    $blocks = preg_split('/\n{2,}/', trim($text)) ?: [];
    $out = [];
    $slugCounts = [];

    foreach ($blocks as $block) {
        $block = trim($block);
        if ($block === '') continue;

        if (preg_match('/^@@SEBLOCK(\d+)@@$/', $block, $bm)) {
            $out[] = $placeholders[(int)$bm[1]] ?? '';
            continue;
        }

        // Heading ## or ###
        if (preg_match('/^(#{2,3})\s+(.+)$/', $block, $hm)) {
            $lvl = strlen($hm[1]);
            $plainText = trim(strip_tags(se_render_inline_markdown($hm[2])));
            $baseSlug = se_slugify_heading($plainText);
            $cnt = ($slugCounts[$baseSlug] ?? 0) + 1;
            $slugCounts[$baseSlug] = $cnt;
            $id = $cnt > 1 ? "{$baseSlug}-{$cnt}" : $baseSlug;
            $toc[] = ['level' => $lvl, 'id' => $id, 'text' => $plainText];
            $out[] = "<h{$lvl} id=\"" . se_h($id) . "\"><a class=\"header-anchor\" href=\"#" . se_h($id) . "\">" .
                se_render_inline_markdown($hm[2]) . "</a></h{$lvl}>";
            continue;
        }

        // Horizontal rule
        if (preg_match('/^([-*_]){3,}$/', $block)) {
            $out[] = '<hr>';
            continue;
        }

        // Table
        $lines = explode("\n", $block);
        if (count($lines) >= 2 && str_contains($lines[0], '|') && preg_match('/^\|?\s*[-:|\s]+$/', $lines[1])) {
            $parseRow = fn(string $line) => array_map('trim', explode('|', trim($line, " \t|")));
            $ths = $parseRow($lines[0]);
            $tHtml = '<div class="table-scroll"><table><thead><tr>';
            foreach ($ths as $h) $tHtml .= '<th>' . se_render_inline_markdown($h) . '</th>';
            $tHtml .= '</tr></thead><tbody>';
            for ($i = 2; $i < count($lines); $i++) {
                if (trim($lines[$i]) === '') continue;
                $tds = $parseRow($lines[$i]);
                $tHtml .= '<tr>';
                foreach ($tds as $c) $tHtml .= '<td>' . se_render_inline_markdown($c) . '</td>';
                $tHtml .= '</tr>';
            }
            $tHtml .= '</tbody></table></div>';
            $out[] = $tHtml;
            continue;
        }

        // Unordered list
        if (preg_match('/^[-*]\s+/', $lines[0])) {
            $lis = '';
            foreach ($lines as $l) {
                $lClean = (string)preg_replace('/^[-*]\s+/', '', $l);
                $lis .= '<li>' . se_render_inline_markdown($lClean) . '</li>';
            }
            $out[] = "<ul>{$lis}</ul>";
            continue;
        }

        // Ordered list
        if (preg_match('/^\d+\.\s+/', $lines[0])) {
            $lis = '';
            foreach ($lines as $l) {
                $lClean = (string)preg_replace('/^\d+\.\s+/', '', $l);
                $lis .= '<li>' . se_render_inline_markdown($lClean) . '</li>';
            }
            $out[] = "<ol>{$lis}</ol>";
            continue;
        }

        // Blockquote
        if (str_starts_with($lines[0], '>')) {
            $qLines = array_map(fn($l) => trim(ltrim($l, '>')), $lines);
            $out[] = '<blockquote><p>' . se_render_inline_markdown(implode(' ', $qLines)) . '</p></blockquote>';
            continue;
        }

        // Handle inline block placeholder mixed inside text
        $rendered = se_render_inline_markdown(implode("\n", $lines));
        $rendered = (string)preg_replace_callback('/@@SEBLOCK(\d+)@@/', function ($bm) use ($placeholders) {
            return $placeholders[(int)$bm[1]] ?? '';
        }, $rendered);
        $out[] = '<p>' . nl2br($rendered) . '</p>';
    }

    return implode("\n", $out);
}
