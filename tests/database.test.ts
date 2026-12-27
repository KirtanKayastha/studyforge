import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const alice = '10000000-0000-4000-8000-000000000001';
const bob = '10000000-0000-4000-8000-000000000002';
const documentId = '20000000-0000-4000-8000-000000000001';
const fixture = String.raw`
  create role anon;
  create role authenticated;
  create schema auth;
  create schema storage;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (bucket_id text, name text);
  create function storage.foldername(text) returns text[] language sql as $$ select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'),1)-1] $$;
  create function storage.extension(text) returns text language sql as $$ select reverse(split_part(reverse($1), '.', 1)) $$;
  alter table storage.objects enable row level security;
  grant usage on schema auth, storage to authenticated, anon;
  grant select,insert,delete on storage.objects to authenticated, anon;
`;

test('migration enforces ownership, private file access, atomic grading and daily limits', async () => {
  const db = new PGlite();
  try {
    await db.exec(fixture);
    await db.exec(await readFile('supabase/migrations/202612270001_studyforge.sql', 'utf8'));
    await db.query('insert into auth.users values ($1), ($2)', [alice, bob]);
    const asUser = async (id: string) => {
      await db.exec('set role authenticated');
      await db.query("select set_config('test.uid', $1, false)", [id]);
    };
    await asUser(alice);
    const path = alice + '/' + documentId + '.pdf';
    const addFile = (name: string) =>
      db.query("insert into storage.objects values ('studyforge-pdfs', $1)", [name]);
    await addFile(path);
    await addFile(alice + '/unused.pdf');
    await assert.rejects(addFile(alice + '/file.txt'));
    await db.query(
      "insert into documents (id,title,kind,filename,bytes,storage_path) values ($1,'Biology','pdf','lecture.pdf',200,$2)",
      [documentId, path],
    );
    await db.query(
      "insert into documents (title,kind,filename,bytes,storage_path) values ('Biology copy','pdf','lecture.pdf',200,$1)",
      [alice + '/second.pdf'],
    );
    await db.exec('delete from storage.objects');
    assert.deepEqual((await db.query('select name from storage.objects')).rows, [{ name: path }]);
    const questions = [
      { id: 'q1', topic: 'Cells', correctIndex: 1, source: 'p1', explanation: 'Explanation' },
      { id: 'q2', topic: 'Osmosis', correctIndex: 2, source: 'p2', explanation: 'Explanation' },
    ];
    await db.query("insert into courses (document_id,material,pages) values ($1,$2,'[]')", [
      documentId,
      JSON.stringify({ questions }),
    ]);
    const attempt = (
      await db.query<{ id: string }>(
        "insert into quiz_attempts (document_id,question_ids) values ($1, array['q1','q2']) returning id",
        [documentId],
      )
    ).rows[0].id;
    const grade = async (answers: Record<string, number>) =>
      (
        await db.query<{ outcome: { score: number } }>('select submit_quiz($1,$2) as outcome', [
          attempt,
          JSON.stringify(answers),
        ])
      ).rows[0].outcome;
    await assert.rejects(grade({ q1: 1 }));
    await assert.rejects(grade({ q1: 1, q2: 4 }));
    assert.equal((await db.query('select * from topic_progress')).rows.length, 0);
    const score = await grade({ q1: 1, q2: 1 });
    assert.equal(score.score, 1);
    assert.deepEqual(await grade({ q1: 1, q2: 2 }), score);
    assert.deepEqual(
      (await db.query('select topic, correct, missed from topic_progress order by topic')).rows,
      [
        { topic: 'Cells', correct: 1, missed: 0 },
        { topic: 'Osmosis', correct: 0, missed: 1 },
      ],
    );
    await db.exec('select mark_study_day()');
    assert.equal((await db.query('select * from study_days')).rows.length, 1);
    const slots = await db.query<{ ok: boolean }>(
      "select take_ai_slot('generation') as ok from generate_series(1,9)",
    );
    assert.equal(slots.rows.filter((r) => r.ok).length, 8);
    await assert.rejects(db.exec('update topic_progress set correct = 5'));
    await asUser(bob);
    for (const table of [
      'documents',
      'courses',
      'quiz_attempts',
      'topic_progress',
      'study_days',
      'storage.objects',
    ]) {
      assert.deepEqual((await db.query('select * from ' + table)).rows, [], table);
    }
    await assert.rejects(grade({ q1: 1, q2: 2 }));
    await assert.rejects(addFile(path));
    await assert.rejects(
      db.query(
        "insert into documents (title,kind,filename,bytes,storage_path) values ('Other','pdf','lecture.pdf',200,$1)",
        [alice + '/other.pdf'],
      ),
    );
    await assert.rejects(
      db.query("insert into quiz_attempts (document_id,question_ids) values ($1, array['q1'])", [
        documentId,
      ]),
    );
    assert.deepEqual((await db.query("select take_ai_slot('generation') as ok")).rows, [
      { ok: true },
    ]);
    await db.exec('reset role; set role anon');
    await assert.rejects(db.exec('select * from documents'));
    await assert.rejects(db.exec('select mark_study_day()'));
    assert.deepEqual((await db.query('select * from storage.objects')).rows, []);
  } finally {
    await db.close();
  }
});
