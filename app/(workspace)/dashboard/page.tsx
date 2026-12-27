import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleCheck,
  Flame,
  LibraryBig,
  Plus,
  Target,
} from 'lucide-react';
import { requireAccount } from '@/lib/queries';
import { recentStudyDays, studyStreak, weakness, type Topic } from '@/lib/study';
import { SourceCard, libraryFields, type LibraryItem } from '@/components/source-card';

export const metadata: Metadata = { title: 'Dashboard' };

type TopicRow = Topic & { document_id: string; documents: { title: string } };

export default async function Dashboard() {
  const { db } = await requireAccount();
  const [recent, courses, quizzes, progress, activity] = await Promise.all([
    db
      .from('documents')
      .select(libraryFields, { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(4)
      .returns<LibraryItem[]>(),
    db.from('courses').select('document_id', { count: 'exact', head: true }),
    db
      .from('quiz_attempts')
      .select('id', { count: 'exact', head: true })
      .not('completed_at', 'is', null),
    db
      .from('topic_progress')
      .select('topic,correct,missed,document_id,documents(title)')
      .returns<TopicRow[]>(),
    db.from('study_days').select('day').order('day', { ascending: false }).limit(1000),
  ]);
  if ([recent, courses, quizzes, progress, activity].some((response) => response.error))
    throw new Error('Could not load study progress.');
  const days = activity.data?.map((item) => item.day) ?? [];
  const streak = studyStreak(days);
  const week = recentStudyDays(days);
  const topics = progress.data ?? [];
  const correct = topics.reduce((sum, t) => sum + t.correct, 0);
  const total = topics.reduce((sum, t) => sum + t.correct + t.missed, 0);
  const weak = topics
    .filter((t) => t.missed && t.correct / (t.missed + t.correct) < 0.8)
    .sort((a, b) => weakness(b) - weakness(a))
    .slice(0, 5);
  const first = recent.data?.[0];
  const next = weak.length
    ? '/library/' + weak[0].document_id + '?tab=quiz'
    : first
      ? '/library/' + first.id
      : '/library/new';
  const stats = [
    {
      label: 'Study streak',
      value: streak + (streak === 1 ? ' day' : ' days'),
      icon: Flame,
      color: 'peach',
    },
    { label: 'Courses ready', value: courses.count ?? 0, icon: LibraryBig, color: 'green' },
    { label: 'Quizzes taken', value: quizzes.count ?? 0, icon: CircleCheck, color: 'lavender' },
    {
      label: 'Quiz accuracy',
      value: total ? Math.round((100 * correct) / total) + '%' : '—',
      icon: Target,
      color: 'blue',
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="kicker">YOUR WORKSPACE</div>
          <h1>Study dashboard</h1>
        </div>
      </div>
      <section className="dashboard-hero">
        <div className="art-grid" />
        <div>
          <div className="kicker">
            <span className="status-dot" /> {first ? 'UP NEXT' : 'GET STARTED'}
          </div>
          <h2>
            {weak.length
              ? 'Give ' + weak[0].topic + ' another go.'
              : first
                ? 'Pick up with ' + first.title + '.'
                : 'Let’s build your first course.'}
          </h2>
          <p>
            {weak.length
              ? 'Practice questions will revisit the topics you’ve missed.'
              : first
                ? 'A short review today can make tomorrow easier.'
                : 'Add your notes or a PDF to start learning.'}
          </p>
          <Link className="button button-lime" href={next}>
            {first ? (
              <>
                {weak.length ? 'Practice now' : 'Continue studying'} <ArrowRight size={17} />
              </>
            ) : (
              <>
                <Plus size={17} /> Add material
              </>
            )}
          </Link>
        </div>
        <div className="dashboard-art" aria-hidden="true">
          <div className="card-sketch" />
          <div className="card-sketch" />
          <div className="card-sketch">
            <LibraryBig size={48} strokeWidth={1.4} />
          </div>
        </div>
      </section>
      <div className="stat-grid">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <article key={label} className="panel stat">
            <div className={'feature-icon ' + color}>
              <Icon size={20} />
            </div>
            <div>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          </article>
        ))}
      </div>
      <div className="dashboard-grid">
        <section>
          <div className="section-heading">
            <h2>Recent material</h2>
            <Link className="text-button" href="/library">
              View all <ArrowRight size={15} />
            </Link>
          </div>
          {first ? (
            <div className="source-list">
              {recent.data?.map((item) => (
                <SourceCard item={item} key={item.id} />
              ))}
            </div>
          ) : (
            <div className="panel small-empty">
              <LibraryBig size={25} />
              <p>Your latest PDFs and notes will appear here.</p>
            </div>
          )}
        </section>
        <div className="dashboard-side">
          <section>
            <div className="section-heading">
              <h2>Topics to revisit</h2>
            </div>
            <div className="panel focus-panel">
              {weak.length ? (
                weak.map((t) => {
                  const accuracy = Math.round((t.correct / (t.correct + t.missed)) * 100);
                  return (
                    <Link
                      className="topic-row"
                      key={t.document_id + t.topic}
                      href={'/library/' + t.document_id + '?tab=quiz'}
                    >
                      <span>
                        <strong>{t.topic}</strong>
                        <small>{t.documents.title}</small>
                      </span>
                      <span>
                        {accuracy}% <ArrowUpRight size={15} />
                      </span>
                    </Link>
                  );
                })
              ) : (
                <div className="small-empty">
                  <Target size={25} />
                  <p>
                    {total
                      ? 'All reviewed topics are at 80% or better.'
                      : 'Take a quiz to see which topics need more practice.'}
                  </p>
                </div>
              )}
            </div>
          </section>
          <section>
            <div className="section-heading">
              <h2>Last seven days</h2>
            </div>
            <div className="panel week-panel">
              <ul>
                {week.map((day) => (
                  <li
                    key={day.id}
                    aria-label={day.label + (day.active ? ', studied' : ', no activity')}
                    aria-current={day.today ? 'date' : undefined}
                  >
                    <span aria-hidden="true">{day.name}</span>
                    <span className={'week-dot' + (day.active ? ' active' : '')} aria-hidden="true">
                      {day.active ? <Check size={16} /> : '·'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="footnote">
              Review flashcards, finish a quiz, or use chat to build your streak. Days reset at
              midnight UTC.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
