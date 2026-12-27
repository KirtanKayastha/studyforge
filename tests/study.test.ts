import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPdf } from '../lib/pdf';
import {
  findSources,
  formatBytes,
  noteSources,
  pdfValidation,
  recentStudyDays,
  studyStreak,
  weakness,
  weightedQuiz,
} from '../lib/study';

test('PDF validation checks the extension, byte limit, and header independently', () => {
  assert.equal(pdfValidation('lecture.PDF', 6_000_000, '%PDF-1.7'), null);
  assert.match(pdfValidation('lecture.pdf', 6_000_001, '%PDF-')!, /6 MB/);
  assert.match(pdfValidation('lecture.txt', 300, '%PDF-')!, /extension/);
  assert.match(pdfValidation('lecture.pdf', 300, 'hello')!, /header/);
  assert.match(pdfValidation('lecture.pdf', 0, '')!, /header/);
  assert.equal(formatBytes(6_000_000), '6.0 MB');
});

test('note sections keep original text and stable citation labels', () => {
  const value = 'A'.repeat(2200) + '\n' + 'B'.repeat(2600) + ' end';
  const pages = noteSources(value);
  assert.deepEqual(
    pages.map((s) => s.label),
    ['Section 1', 'Section 2'],
  );
  assert.deepEqual(
    pages.map((s) => s.id),
    ['s1', 's2'],
  );
  assert.equal(pages.map((s) => s.text).join('\n'), value);
  assert.deepEqual(noteSources('    '), []);
});

test('retrieval ranks relevant excerpts and preserves original source IDs', () => {
  const pages = Array.from({ length: 8 }, (_, i) => ({
    id: 'p' + (i + 1),
    label: 'Page ' + (i + 1),
    text: 'Cells contain organelles.',
  }));
  pages[6].text = 'A'.repeat(2500) + ' Osmosis takes place across membranes.';
  const results = findSources('How does osmosis work?', pages);
  assert.equal(results.length, 6);
  assert.equal(results[0].id, 'p7');
  assert.match(results[0].text, /Osmosis/);
  assert.equal(new Set(results.map((p) => p.id)).size, results.length);
});

test('streak includes yesterday until today ends, crossing year boundaries', () => {
  const days = ['2025-12-31', '2025-12-30', '2025-12-28'];
  assert.equal(studyStreak(days, '2026-01-01'), 2);
  assert.equal(studyStreak([...days, '2026-01-01', '2026-01-01'], '2026-01-01'), 3);
  assert.equal(studyStreak(days, '2026-01-02'), 0);
  assert.equal(studyStreak([], '2026-01-02'), 0);
  const week = recentStudyDays(days, '2026-01-01');
  assert.equal(week[0].id, '2025-12-26');
  assert.equal(week[6].today, true);
  assert.deepEqual(
    week.filter((d) => d.active).map((d) => d.id),
    ['2025-12-28', '2025-12-30', '2025-12-31'],
  );
});

test('quiz favors missed topics without repeating questions or exceeding the pool', () => {
  const questions = Array.from({ length: 12 }, (_, i) => ({
    id: 'q' + i,
    topic: i < 6 ? 'A' : 'B',
    prompt: 'Q' + i,
    options: ['a', 'b', 'c', 'd'],
    correctIndex: 0,
    explanation: 'a',
    source: 'p1',
  }));
  const missed = { topic: 'B', correct: 0, missed: 3 };
  const draws = Array.from(
    { length: 100 },
    (_, i) => weightedQuiz(questions, [missed], () => i / 100, 1)[0],
  );
  assert.ok(draws.filter((q) => q.topic === 'B').length > 75);
  const quiz = weightedQuiz(questions, [missed], () => 0.45);
  assert.equal(quiz.length, 6);
  assert.equal(new Set(quiz.map((q) => q.id)).size, 6);
  assert.equal(weightedQuiz(questions.slice(0, 2), []).length, 2);
  assert.ok(weakness(missed) > weakness({ ...missed, correct: 10 }));
  assert.equal(weakness({ topic: 'A', correct: 1, missed: 0 }), 0);
});

function makePdf(texts: string[]) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' +
      texts.length +
      ' /Kids [' +
      texts.map((_, i) => 4 + i * 2 + ' 0 R').join(' ') +
      '] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (const [i, text] of texts.entries()) {
    const stream = 'BT /F1 12 Tf 50 700 Td (' + text + ') Tj ET';
    objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ' +
        (5 + i * 2) +
        ' 0 R >>',
      '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
    );
  }
  let pdf = '%PDF-1.4\n';
  let offsets = '0000000000 65535 f \n';
  for (const [i, object] of objects.entries()) {
    offsets += String(pdf.length).padStart(10, '0') + ' 00000 n \n';
    pdf += i + 1 + ' 0 obj\n' + object + '\nendobj\n';
  }
  const offset = pdf.length;
  pdf +=
    'xref\n0 ' +
    (objects.length + 1) +
    '\n' +
    offsets +
    'trailer\n<< /Size ' +
    (objects.length + 1) +
    ' /Root 1 0 R >>\nstartxref\n' +
    offset +
    '\n%%EOF';
  return new TextEncoder().encode(pdf);
}

test('PDF extraction skips blank pages without renumbering citations', async () => {
  const pages = await extractPdf(
    makePdf(['First page of science notes.', '', 'Last page explains the topic.']),
  );
  assert.deepEqual(
    pages.map(({ label }) => label),
    ['Page 1', 'Page 3'],
  );
  assert.match(pages[1].text, /Last page/);
  await assert.rejects(extractPdf(makePdf([''])), /selectable text/);
});
