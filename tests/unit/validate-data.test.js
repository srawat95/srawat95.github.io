import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateAll, checkKatexInText } from '../../scripts/validate-data.js';

describe('Data & Schema Validator', () => {
  it('passes validation on the repository /data directory', () => {
    const result = validateAll({ rootDir: '.' });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.stats.questions).toBeGreaterThanOrEqual(12);
    expect(result.stats.solutions).toBe(result.stats.questions);
  });

  it('flags KaTeX syntax errors', () => {
    const errors = [];
    checkKatexInText('Broken math $\\frac{1}{$', 'test-case', errors);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('catches answers referencing non-existent option IDs', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'se-val-'));
    try {
      fs.cpSync('data', path.join(tmpDir, 'data'), { recursive: true });
      fs.cpSync('src', path.join(tmpDir, 'src'), { recursive: true });

      const solPath = path.join(tmpDir, 'data', 'solutions', 'physics', 'kinematics.json');
      const solJson = JSON.parse(fs.readFileSync(solPath, 'utf8'));
      solJson.solutions['PHY-KIN-000001'].answer.correct = ['Z'];
      fs.writeFileSync(solPath, JSON.stringify(solJson), 'utf8');

      const result = validateAll({ rootDir: tmpDir });
      expect(result.ok).toBe(false);
      expect(result.errors.some((e) => e.includes('does not match any option ID'))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
