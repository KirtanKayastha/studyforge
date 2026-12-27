import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="error-page">
      <h1>Page unavailable</h1>
      <p>This page doesn’t exist or is outside your library.</p>
      <Link className="button button-primary" href="/library">
        Back to library
      </Link>
    </main>
  );
}
