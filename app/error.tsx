'use client';

import Link from 'next/link';

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="error-page">
      <h1>Something didn’t load.</h1>
      <p>
        Check your connection and try again. If you’re setting up StudyForge, make sure the Supabase
        migration has run.
      </p>
      <button className="button button-primary" onClick={reset}>
        Try again
      </button>
      <Link className="back-link" href="/">
        Return home
      </Link>
    </main>
  );
}
