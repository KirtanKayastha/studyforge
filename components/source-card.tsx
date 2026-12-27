import Link from 'next/link';
import { ArrowUpRight, FileText, NotebookPen } from 'lucide-react';
import { formatBytes, type DocumentRow } from '@/lib/study';

type CourseStatus = { generated_at: string };
export type LibraryItem = Pick<
  DocumentRow,
  'id' | 'title' | 'kind' | 'filename' | 'bytes' | 'created_at'
> & { courses: CourseStatus[] | CourseStatus | null };
export const libraryFields = 'id,title,kind,filename,bytes,created_at,courses(generated_at)';

export function SourceCard({ item }: { item: LibraryItem }) {
  const pdf = item.kind === 'pdf';
  const ready = Array.isArray(item.courses) ? item.courses.length > 0 : Boolean(item.courses);
  const date = new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(item.created_at));
  return (
    <Link href={'/library/' + item.id} className="source-card">
      <div className={'feature-icon ' + (pdf ? 'peach' : 'green')}>
        {pdf ? <FileText size={21} /> : <NotebookPen size={21} />}
      </div>
      <div className="source-main">
        <strong>{item.title}</strong>
        <div className="source-meta">
          {pdf ? (
            <>
              <span title={item.filename ?? ''}>{item.filename}</span>
              <span>{formatBytes(item.bytes ?? 0)}</span>
            </>
          ) : (
            <span>Pasted notes</span>
          )}
          <span>{date}</span>
        </div>
      </div>
      <div className={'pill ' + (ready ? 'pill-green' : '')}>
        {ready ? 'Course ready' : 'New material'}
      </div>
      <ArrowUpRight className="source-arrow" size={18} />
    </Link>
  );
}
