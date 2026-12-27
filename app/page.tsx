import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Brain,
  FileText,
  Layers3,
  MessageSquareQuote,
  Sparkles,
} from 'lucide-react';
import { Brand } from '@/components/brand';
import { account } from '@/lib/queries';

const features = [
  {
    icon: Layers3,
    title: 'Make it memorable',
    text: 'Turn dense material into clear summaries and flashcards you can review in minutes.',
    color: 'green',
  },
  {
    icon: Brain,
    title: 'Practice what needs work',
    text: 'Take short quizzes that bring back the topics you’ve missed more often.',
    color: 'peach',
  },
  {
    icon: MessageSquareQuote,
    title: 'Get answers with receipts',
    text: 'Ask your material a question and see exactly which page or notes section it came from.',
    color: 'lavender',
  },
];

export default async function Home() {
  const user = await account();
  const target = user ? '/dashboard' : '/login';
  return (
    <div className="marketing">
      <header className="marketing-nav container">
        <Brand />
        <div className="marketing-nav-links">
          <Link className="nav-text" href="#features">
            How it works
          </Link>
          <Link className="button button-outline" href={target}>
            {user ? 'Dashboard' : 'Sign in'} <ArrowRight size={16} />
          </Link>
        </div>
      </header>
      <main id="main" className="container">
        <section className="hero">
          <div className="hero-content">
            <div className="kicker">
              <span className="status-dot" /> A BETTER WAY TO STUDY
            </div>
            <h1>
              From notes to <em>know-how.</em>
            </h1>
            <p>
              Bring a PDF or paste your notes. StudyForge turns your material into a personal course
              you can review, quiz yourself on, and ask questions about.
            </p>
            <Link href={target} className="button button-primary button-large">
              {user ? 'Open my workspace' : 'Start studying'} <ArrowRight size={19} />
            </Link>
            <div className="hero-note">
              <BookOpen size={16} /> Your material. Your pace.
            </div>
          </div>
          <div
            className="hero-art"
            aria-label="Example of a StudyForge course based on biology notes"
          >
            <div className="art-grid" />
            <span className="art-label">
              <span /> A LOOK INSIDE
            </span>
            <Sparkles className="art-spark" size={43} strokeWidth={1.3} />
            <div className="art-paper art-paper-back" />
            <div className="art-paper art-paper-middle" />
            <div className="art-paper art-paper-front">
              <div className="example-top">
                <div className="example-icon">
                  <FileText size={20} />
                </div>
                <div>
                  <strong>Biology notes</strong>
                  <small>YOUR STUDY COURSE</small>
                </div>
              </div>
              <div className="example-rule" />
              <small className="example-caption">FLASHCARD · 01</small>
              <strong className="example-question">What is active transport?</strong>
              <div className="example-source">
                Page 4 <ArrowRight size={13} />
              </div>
            </div>
            <span className="art-chip">
              <Sparkles size={15} /> Ready to review
            </span>
            <span className="art-index">01 / STUDY SESSION</span>
          </div>
        </section>
        <section id="features" className="feature-section" aria-labelledby="feature-heading">
          <div className="kicker">
            <span className="status-dot" /> THE STUDY TOOLKIT
          </div>
          <h2 id="feature-heading">Everything clicks into place.</h2>
          <div className="feature-grid">
            {features.map(({ icon: Icon, title, text, color }) => (
              <article className="feature-card" key={title}>
                <div className={'feature-icon ' + color}>
                  <Icon size={23} />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="marketing-footer container">
        <Brand />
        <span>Built for the way you learn.</span>
      </footer>
    </div>
  );
}
