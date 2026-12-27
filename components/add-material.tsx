'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  FileText,
  LoaderCircle,
  LockKeyhole,
  NotebookPen,
  UploadCloud,
  X,
} from 'lucide-react';
import { browserDatabase } from '@/lib/supabase/client';
import { formatBytes, NOTES_LIMIT, PDF_BUCKET, pdfValidation } from '@/lib/study';

export function AddMaterial({ userId }: { userId: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<'pdf' | 'notes'>('pdf');
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [checking, setChecking] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const validationId = useRef(0);
  const isPdf = mode === 'pdf';

  async function choose(files: FileList | null) {
    if (busy || !files?.length) return;
    const request = ++validationId.current;
    setError('');
    setFile(null);
    setChecking(true);
    try {
      if (files.length !== 1) return setError('Choose one PDF at a time.');
      const candidate = files[0];
      const header = await candidate.slice(0, 5).text();
      if (request !== validationId.current) return;
      const message = pdfValidation(candidate.name, candidate.size, header);
      if (message) return setError(message);
      if (candidate.name.length > 255)
        return setError('Shorten the filename to 255 characters or fewer.');
      setFile(candidate);
      setTitle(candidate.name.replace(/\.pdf$/i, '').slice(0, 140));
    } catch {
      setError('Could not read that file. Try selecting it again.');
    } finally {
      if (request === validationId.current) setChecking(false);
    }
  }

  async function save() {
    if (busy || checking) return;
    setError('');
    if (isPdf && !file) return setError('Choose a PDF to continue.');
    if (!title.trim()) return setError('Give this material a title.');
    if (!isPdf && notes.trim().length < 20)
      return setError('Paste at least 20 characters of notes.');
    setBusy(true);
    try {
      const db = browserDatabase();
      const id = crypto.randomUUID();
      const path = userId + '/' + id + '.pdf';
      if (isPdf && file) {
        const { error } = await db.storage
          .from(PDF_BUCKET)
          .upload(path, file, { contentType: 'application/pdf', upsert: false });
        if (error) {
          setError(
            'Upload failed. Check your connection and the private storage bucket, then try again.',
          );
          return;
        }
      }
      const { error } = await db
        .from('documents')
        .insert({
          id,
          title: title.trim(),
          kind: mode,
          ...(isPdf
            ? { filename: file!.name, storage_path: path, bytes: file!.size }
            : { notes: notes.trim() }),
        });
      if (error) {
        if (isPdf) await db.storage.from(PDF_BUCKET).remove([path]);
        setError('We couldn’t save this material. Check your session and try again.');
        return;
      }
      router.push('/library/' + id);
      router.refresh();
    } catch {
      setError('Could not save your material. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="panel import-panel"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="switcher" role="group" aria-label="Material type">
        {(['pdf', 'notes'] as const).map((choice) => (
          <button
            key={choice}
            type="button"
            disabled={busy || checking}
            aria-pressed={mode === choice}
            onClick={() => {
              if (choice !== mode) {
                setMode(choice);
                setTitle(
                  choice === 'pdf' ? (file?.name.replace(/\.pdf$/i, '').slice(0, 140) ?? '') : '',
                );
                setError('');
              }
            }}
          >
            {choice === 'pdf' ? <FileText size={18} /> : <NotebookPen size={18} />}
            {choice === 'pdf' ? 'Upload PDF' : 'Paste notes'}
          </button>
        ))}
      </div>
      <fieldset disabled={busy} className="form-stack">
        {isPdf && (
          <>
            <input
              hidden
              type="file"
              accept=".pdf,application/pdf"
              ref={picker}
              onChange={(e) => {
                void choose(e.currentTarget.files);
                e.currentTarget.value = '';
              }}
            />
            {file ? (
              <div className="file-preview">
                <FileText size={24} />
                <div>
                  <strong>{file.name}</strong>
                  <span>{formatBytes(file.size)}</span>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Remove selected PDF"
                  onClick={() => {
                    setFile(null);
                    setTitle('');
                  }}
                >
                  <X size={18} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={'dropzone' + (dragging ? ' dragging' : '')}
                onClick={() => picker.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void choose(e.dataTransfer.files);
                }}
              >
                <span className="feature-icon green">
                  <UploadCloud size={24} />
                </span>
                <strong>{checking ? 'Checking file…' : 'Choose a PDF or drop it here'}</strong>
                <span>Up to 6 MB · Selectable text works best</span>
              </button>
            )}
          </>
        )}
        <label htmlFor="title">Title</label>
        <input
          id="title"
          required
          maxLength={140}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Cell biology, chapter 2"
        />
        {!isPdf && (
          <>
            <label htmlFor="notes">Your notes</label>
            <textarea
              id="notes"
              required
              rows={10}
              maxLength={NOTES_LIMIT}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Paste lecture notes, reading highlights, or your study outline…"
            />
            <span className="counter">{notes.length.toLocaleString('en-US')} / 40,000</span>
          </>
        )}
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
        <button className="button button-primary" disabled={busy || checking}>
          {busy && <LoaderCircle className="spin" size={18} />}
          {busy ? 'Saving…' : 'Save to library'} <ArrowRight size={17} />
        </button>
      </fieldset>
      <p className="privacy">
        <LockKeyhole size={15} /> Only you can access this material. AI generation is a separate
        step.
      </p>
    </form>
  );
}
