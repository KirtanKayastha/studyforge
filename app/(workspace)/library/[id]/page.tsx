import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, FileText, NotebookPen } from 'lucide-react';
import { z } from 'zod';
import { getCourse, getDocument, requireAccount } from '@/lib/queries';
import { formatBytes, noteSources } from '@/lib/study';
import { CourseStudio } from '@/components/course-studio';

export const metadata = { title: 'Study course' };
export const maxDuration = 120;

export default async function CoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { db } = await requireAccount();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [doc, course, query] = await Promise.all([
    getDocument(db, id),
    getCourse(db, id),
    searchParams,
  ]);
  if (!doc) notFound();
  const pdf = doc.kind === 'pdf';
  const date = new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(doc.created_at));
  const material = course
    ? {
        overview: course.material.overview,
        sections: course.material.sections,
        flashcards: course.material.flashcards,
        questionCount: course.material.questions.length,
      }
    : null;
  return (
    <div className="course-page">
      <Link className="back-link" href="/library">
        <ArrowLeft size={16} /> Library
      </Link>
      <div className="page-heading course-heading">
        <div>
          <div className="kicker">
            {pdf ? <FileText size={15} /> : <NotebookPen size={15} />} {pdf ? 'PDF' : 'NOTES'} ·{' '}
            {date}
          </div>
          <h1>{doc.title}</h1>
          {pdf && (
            <p>
              {doc.filename} · {formatBytes(doc.bytes ?? 0)}
            </p>
          )}
        </div>
      </div>
      <CourseStudio
        key={id + (course ? '-ready' : '-new')}
        id={id}
        initialTab={query.tab}
        material={material}
        storagePath={doc.storage_path}
        sources={course?.pages ?? noteSources(doc.notes ?? '')}
      />
    </div>
  );
}
