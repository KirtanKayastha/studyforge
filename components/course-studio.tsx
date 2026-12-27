'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ExternalLink,
  FileText,
  Layers3,
  ListChecks,
  LoaderCircle,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { askStudy, finishQuiz, generateCourse, recordReview, startQuiz } from '@/app/actions';
import { browserDatabase } from '@/lib/supabase/client';
import {
  PDF_BUCKET,
  utcDay,
  type ChatAnswer,
  type Material,
  type QuizQuestion,
  type QuizResult,
  type Source,
} from '@/lib/study';

type VisibleMaterial = Pick<Material, 'overview' | 'sections' | 'flashcards'> & {
  questionCount: number;
};
type Props = {
  id: string;
  initialTab?: string;
  material: VisibleMaterial | null;
  storagePath: string | null;
  sources: Source[];
};
type Cite = (ids: string[]) => React.ReactNode;
const tabs = [
  { id: 'summary', label: 'Summary', icon: BookOpen },
  { id: 'cards', label: 'Flashcards', icon: Layers3 },
  { id: 'quiz', label: 'Quiz', icon: ListChecks },
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'source', label: 'Source', icon: FileText },
];

export function CourseStudio({ id, initialTab, material, storagePath, sources }: Props) {
  const [tab, setTab] = useState(tabs.find((t) => t.id === initialTab)?.id ?? 'summary');
  const [source, setSource] = useState<Source | null>(null);
  const [busy, transition] = useTransition();
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const cite: Cite = (ids) => (
    <div className="citations">
      {ids.map((sourceId) => {
        const entry = sourceMap.get(sourceId);
        if (!entry) return null;
        return (
          <button
            key={sourceId}
            className="citation"
            onClick={() => {
              setSource(entry);
              dialog.current?.showModal();
            }}
          >
            <FileText size={13} /> {entry.label}
          </button>
        );
      })}
    </div>
  );
  const original = (
    <section className="panel source-panel">
      <div className="section-heading">
        <h2>Original material</h2>
        {storagePath && <PdfLink path={storagePath} />}
      </div>
      {sources.length ? (
        sources.map((s) => (
          <article className="source-text" key={s.id}>
            <h3>{s.label}</h3>
            <p>{s.text}</p>
          </article>
        ))
      ) : (
        <p>Open the private PDF to view your original file.</p>
      )}
    </section>
  );

  if (!material)
    return (
      <div className="course-stack">
        <section className="panel generate-panel">
          <span className="feature-icon green">
            <Sparkles size={25} />
          </span>
          <h2>Ready to make this a course?</h2>
          <p>
            Generate a summary, flashcards, and a practice quiz. You’ll also be able to ask
            questions with source citations.
          </p>
          <button
            className="button button-primary"
            disabled={busy}
            onClick={() => {
              setError('');
              transition(async () => {
                try {
                  const result = await generateCourse(id);
                  if (result.error) setError(result.error);
                  else router.refresh();
                } catch {
                  setError('Unable to generate this course. Try again.');
                }
              });
            }}
          >
            {busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}
            {busy ? 'Building your course…' : 'Generate course'}
          </button>
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          <p className="footnote">
            Generation sends your title and source text to OpenAI.{' '}
            {storagePath ? 'Use an unlocked PDF with selectable text, up to 120 pages. ' : ''}Check
            AI-generated material against your source.
          </p>
        </section>
        {original}
      </div>
    );

  return (
    <div className="course-stack">
      <nav className="study-tabs" aria-label="Study modes">
        {tabs.map(({ id: value, label, icon: Icon }) => (
          <button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>
            <Icon size={17} />
            {label}
          </button>
        ))}
      </nav>
      <div hidden={tab !== 'summary'}>
        <section className="panel summary-panel">
          <div className="kicker">
            <Sparkles size={16} /> COURSE OVERVIEW
          </div>
          <h2>Key ideas</h2>
          <p className="overview">{material.overview}</p>
          {material.sections.map((s, index) => (
            <article className="summary-section" key={index}>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              {cite(s.sources)}
            </article>
          ))}
          <button className="button button-primary" onClick={() => setTab('cards')}>
            Review flashcards <ArrowRight size={17} />
          </button>
        </section>
      </div>
      <div hidden={tab !== 'cards'}>
        <Flashcards
          id={id}
          cards={material.flashcards}
          cite={cite}
          goToQuiz={() => setTab('quiz')}
        />
      </div>
      <div hidden={tab !== 'quiz'}>
        <Quiz id={id} count={material.questionCount} cite={cite} />
      </div>
      <div hidden={tab !== 'chat'}>
        <Chat id={id} cite={cite} />
      </div>
      {tab === 'source' && original}
      <p className="footnote">AI can make mistakes. Open a citation to check the source.</p>
      <dialog className="source-dialog" ref={dialog} aria-labelledby="citation-title">
        <div className="section-heading">
          <h2 id="citation-title">{source?.label}</h2>
          <button
            className="icon-button"
            aria-label="Close citation"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <p>{source?.text}</p>
        {storagePath && <PdfLink path={storagePath} page={source?.id.slice(1)} />}
      </dialog>
    </div>
  );
}

function PdfLink({ path, page }: { path: string; page?: string }) {
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <button
        className="text-button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(false);
          const win = window.open('about:blank', '_blank');
          if (win) win.opener = null;
          try {
            const { data, error } = await browserDatabase()
              .storage.from(PDF_BUCKET)
              .createSignedUrl(path, 90);
            if (error || !data) throw new Error();
            const url = data.signedUrl + (page ? '#page=' + page : '');
            if (win) win.location.href = url;
            else window.location.assign(url);
          } catch {
            win?.close();
            setError(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        Open PDF <ExternalLink size={15} />
      </button>
      {error && (
        <p role="alert" className="inline-error">
          Couldn’t open PDF.
        </p>
      )}
    </div>
  );
}

function Flashcards({
  id,
  cards,
  cite,
  goToQuiz,
}: {
  id: string;
  cards: Material['flashcards'];
  cite: Cite;
  goToQuiz: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const marked = useRef('');
  const card = cards[index];
  function move(i: number) {
    setIndex(i);
    setFlipped(false);
  }
  return (
    <section className="panel practice-panel">
      <div className="section-heading">
        <h2>Flashcards</h2>
        <span className="muted">
          {index + 1} of {cards.length}
        </span>
      </div>
      <progress value={index + 1} max={cards.length} aria-label="Flashcard progress" />
      <button
        className={'flashcard' + (flipped ? ' flipped' : '')}
        onClick={() => {
          const day = utcDay();
          if (marked.current !== day) {
            marked.current = day;
            void recordReview(id)
              .then((ok) => {
                if (!ok) marked.current = '';
              })
              .catch(() => {
                marked.current = '';
              });
          }
          setFlipped(!flipped);
        }}
      >
        <span className="kicker">
          {flipped ? 'ANSWER' : 'QUESTION'} · {card.topic}
        </span>
        <strong>{flipped ? card.back : card.front}</strong>
        <span>
          <RotateCcw size={15} /> {flipped ? 'Show question' : 'Reveal answer'}
        </span>
      </button>
      {flipped && cite([card.source])}
      <div className="controls">
        <button
          className="button button-outline"
          disabled={index === 0}
          onClick={() => move(index - 1)}
        >
          <ArrowLeft size={16} /> Previous
        </button>
        {index + 1 < cards.length ? (
          <button className="button button-primary" onClick={() => move(index + 1)}>
            Next <ArrowRight size={16} />
          </button>
        ) : (
          <button className="button button-primary" onClick={goToQuiz}>
            Take quiz <ArrowRight size={16} />
          </button>
        )}
      </div>
      {index + 1 === cards.length && (
        <button className="text-button" onClick={() => move(0)}>
          <RotateCcw size={15} /> Start over
        </button>
      )}
    </section>
  );
}

function Quiz({ id, count, cite }: { id: string; count: number; cite: Cite }) {
  const [attempt, setAttempt] = useState<{ id: string; questions: QuizQuestion[] } | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, transition] = useTransition();
  const [error, setError] = useState('');
  const q = attempt?.questions[index];
  function begin() {
    setError('');
    transition(async () => {
      try {
        const response = await startQuiz(id);
        if (!response.attempt) return setError(response.error ?? 'Could not start quiz.');
        setAttempt(response.attempt);
        setIndex(0);
        setAnswers({});
        setResult(null);
      } catch {
        setError('Could not start quiz. Try again.');
      }
    });
  }
  function submit() {
    if (!attempt) return;
    setError('');
    transition(async () => {
      try {
        const response = await finishQuiz(attempt.id, answers);
        if (!response.result) return setError(response.error ?? 'Could not score quiz.');
        setResult(response.result);
      } catch {
        setError('Could not score quiz. Try again.');
      }
    });
  }
  return (
    <section className="panel practice-panel">
      {!attempt ? (
        <div className="empty">
          <span className="feature-icon lavender">
            <ListChecks size={25} />
          </span>
          <h2>Practice quiz</h2>
          <p>
            Answer {Math.min(count, 6)} {count === 1 ? 'question' : 'questions'} from this course.
            Topics you miss will come up more often.
          </p>
          <button className="button button-primary" disabled={busy} onClick={begin}>
            {busy ? 'Starting…' : 'Start quiz'} <ArrowRight size={17} />
          </button>
        </div>
      ) : result ? (
        <>
          <div className="result-heading">
            <div className="kicker">QUIZ COMPLETE</div>
            <h2>
              {result.score} of {result.total} correct
            </h2>
            <p>
              {result.score === result.total
                ? 'You got them all. Keep it up!'
                : 'Review your answers below, then try another round.'}
            </p>
            <button className="button button-primary" onClick={begin} disabled={busy}>
              <RotateCcw size={16} /> Practice again
            </button>
          </div>
          {result.details.map((detail) => {
            const question = attempt.questions.find((item) => item.id === detail.id)!;
            const right = detail.selected === detail.correctIndex;
            return (
              <article key={detail.id} className="answer-detail">
                <div className={'answer-label ' + (right ? 'right' : 'wrong')}>
                  {right ? <Check size={16} /> : <X size={16} />}
                  {right ? 'Correct' : 'Review'} · {detail.topic}
                </div>
                <h3>{question.prompt}</h3>
                {!right && <p>Your answer — {question.options[detail.selected]}</p>}
                <p>
                  <strong>Correct answer — {question.options[detail.correctIndex]}</strong>
                </p>
                <p>{detail.explanation}</p>
                {cite([detail.source])}
              </article>
            );
          })}
        </>
      ) : (
        q && (
          <>
            <div className="section-heading">
              <span className="kicker">{q.topic}</span>
              <span className="muted">
                {index + 1} of {attempt.questions.length}
              </span>
            </div>
            <progress aria-label="Quiz progress" value={index + 1} max={attempt.questions.length} />
            <fieldset disabled={busy} className="quiz-options">
              <legend>{q.prompt}</legend>
              {q.options.map((option, i) => (
                <label className={answers[q.id] === i ? 'selected' : ''} key={i}>
                  <input
                    type="radio"
                    name={q.id}
                    checked={answers[q.id] === i}
                    onChange={() => setAnswers({ ...answers, [q.id]: i })}
                  />
                  <span>{String.fromCharCode(65 + i)}</span>
                  {option}
                </label>
              ))}
            </fieldset>
            <div className="controls">
              <button
                className="button button-outline"
                disabled={busy || index === 0}
                onClick={() => setIndex(index - 1)}
              >
                <ArrowLeft size={16} /> Previous
              </button>
              {index + 1 === attempt.questions.length ? (
                <button
                  className="button button-primary"
                  disabled={busy || answers[q.id] === undefined}
                  onClick={submit}
                >
                  {busy ? 'Scoring…' : 'Submit quiz'}
                </button>
              ) : (
                <button
                  className="button button-primary"
                  disabled={busy || answers[q.id] === undefined}
                  onClick={() => setIndex(index + 1)}
                >
                  Next <ArrowRight size={16} />
                </button>
              )}
            </div>
          </>
        )
      )}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function Chat({ id, cite }: { id: string; cite: Cite }) {
  const [turns, setTurns] = useState<(ChatAnswer & { question: string })[]>([]);
  const [input, setInput] = useState('');
  const [pending, transition] = useTransition();
  const [error, setError] = useState('');
  const [asking, setAsking] = useState('');
  const feed = useRef<HTMLDivElement>(null);
  const scroll = () =>
    requestAnimationFrame(() => {
      if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
    });
  return (
    <section className="panel chat-panel">
      <div className="section-heading">
        <h2>Ask your notes</h2>
        {turns.length > 0 && (
          <button className="text-button" disabled={pending} onClick={() => setTurns([])}>
            Clear chat
          </button>
        )}
      </div>
      <p className="footnote">
        This chat stays in the current tab. Questions and relevant excerpts go to OpenAI.
      </p>
      <div className="chat-feed" aria-live="polite" ref={feed}>
        {!turns.length && !pending && (
          <div className="empty">
            <span className="feature-icon green">
              <MessageCircle size={23} />
            </span>
            <h3>What would you like to understand?</h3>
            <p>Try asking for a simpler explanation or an example from your material.</p>
          </div>
        )}
        {turns.map((turn, i) => (
          <div className="chat-turn" key={i}>
            <p className="user-bubble">{turn.question}</p>
            <div className="reply">
              <p>{turn.answer}</p>
              {cite(turn.sources)}
            </div>
          </div>
        ))}
        {pending && (
          <div className="chat-turn">
            <p className="user-bubble">{asking}</p>
            <p className="thinking">
              <LoaderCircle size={16} className="spin" /> Checking your material…
            </p>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="inline-error">
          {error}
        </p>
      )}
      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (pending || input.trim().length < 2) return;
          const question = input.trim();
          setError('');
          setAsking(question);
          setInput('');
          scroll();
          transition(async () => {
            try {
              const response = await askStudy(
                id,
                question,
                turns
                  .slice(-4)
                  .map(({ question, answer }) => ({ question, answer: answer.slice(0, 4000) })),
              );
              if (response.reply) setTurns([...turns, { question, ...response.reply }]);
              else {
                setError(response.error ?? 'Try again.');
                setInput(question);
              }
            } catch {
              setError('Could not send your question. Try again.');
              setInput(question);
            }
            scroll();
          });
        }}
      >
        <input
          aria-label="Question"
          required
          disabled={pending}
          maxLength={700}
          minLength={2}
          placeholder="Ask a question…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          disabled={pending || input.trim().length < 2}
          className="button button-primary"
          aria-label="Send question"
        >
          <Send size={19} />
        </button>
      </form>
    </section>
  );
}
