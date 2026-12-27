import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, LibraryBig, Plus } from 'lucide-react';
import { requireAccount } from '@/lib/queries';
import { DOCUMENT_PAGE_SIZE } from '@/lib/study';
import { SourceCard, libraryFields, type LibraryItem } from '@/components/source-card';

export const metadata: Metadata = { title: 'My library' };

export default async function Library({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { db } = await requireAccount();
  const raw = Number((await searchParams).page);
  const page = Number.isSafeInteger(raw) && raw >= 1 && raw <= 100000 ? raw : 1;
  const start = (page - 1) * DOCUMENT_PAGE_SIZE;
  const { data, count, error } = await db
    .from('documents')
    .select(libraryFields, { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(start, start + DOCUMENT_PAGE_SIZE - 1)
    .returns<LibraryItem[]>();
  if (error) throw new Error('Could not load your library. Check the database migration.');
  const total = count ?? 0;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="kicker">YOUR MATERIALS</div>
          <h1>My library</h1>
          <p>
            {total
              ? total + (total === 1 ? ' source' : ' sources') + ' · Newest first'
              : 'A home for your PDFs, notes, and courses.'}
          </p>
        </div>
      </div>
      {data?.length ? (
        <div className="source-list">
          {data.map((item) => (
            <SourceCard key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <section className="empty panel">
          <div className="feature-icon green">
            <LibraryBig size={25} />
          </div>
          <h2>{total ? 'No more sources on this page' : 'Your library is ready.'}</h2>
          <p>
            {total
              ? 'Go back to the first page to see your sources.'
              : 'Upload a PDF or paste your notes to start a personal course.'}
          </p>
          <Link className="button button-primary" href={total ? '/library' : '/library/new'}>
            {total ? <ArrowLeft size={17} /> : <Plus size={17} />}
            {total ? 'First page' : 'Add your first material'}
          </Link>
        </section>
      )}
      {total > DOCUMENT_PAGE_SIZE && (
        <nav className="pagination" aria-label="Library pages">
          {page > 1 ? (
            <Link className="button button-outline" href={'/library?page=' + (page - 1)}>
              <ArrowLeft size={15} /> Previous
            </Link>
          ) : (
            <span />
          )}
          <span>
            Page {page} of {Math.ceil(total / DOCUMENT_PAGE_SIZE)}
          </span>
          {page * DOCUMENT_PAGE_SIZE < total ? (
            <Link className="button button-outline" href={'/library?page=' + (page + 1)}>
              Next <ArrowRight size={15} />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
