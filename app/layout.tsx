import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'StudyForge — Make it stick', template: '%s | StudyForge' },
  description:
    'Turn your PDFs and notes into a personal study course with summaries, flashcards, quizzes, and source-cited answers.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
