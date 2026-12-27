import { z } from 'zod';

export const PDF_BUCKET = 'studyforge-pdfs';
export const PDF_LIMIT = 6_000_000;
export const NOTES_LIMIT = 40_000;
export const MAX_PDF_PAGES = 120;
export const DOCUMENT_PAGE_SIZE = 25;

export type DocumentRow = {
  id: string;
  title: string;
  kind: 'pdf' | 'notes';
  filename: string | null;
  storage_path: string | null;
  bytes: number | null;
  notes: string | null;
  created_at: string;
};

export type Source = { id: string; label: string; text: string };
export const materialSchema = z.object({
  overview: z.string(),
  sections: z.array(
    z.object({ title: z.string(), text: z.string(), sources: z.array(z.string()) }),
  ),
  flashcards: z.array(
    z.object({ front: z.string(), back: z.string(), topic: z.string(), source: z.string() }),
  ),
  questions: z.array(
    z.object({
      prompt: z.string(),
      options: z.array(z.string()),
      correctIndex: z.number().int(),
      explanation: z.string(),
      topic: z.string(),
      source: z.string(),
    }),
  ),
});
export type Generated = z.infer<typeof materialSchema>;
export type Material = Omit<Generated, 'questions'> & {
  questions: (Generated['questions'][number] & { id: string })[];
};
export type Course = { material: Material; pages: Source[]; generated_at: string };
export type QuizQuestion = Pick<
  Material['questions'][number],
  'id' | 'prompt' | 'options' | 'topic'
>;
export type QuizResult = {
  score: number;
  total: number;
  details: {
    id: string;
    selected: number;
    correctIndex: number;
    explanation: string;
    source: string;
    topic: string;
  }[];
};
export type Topic = { topic: string; correct: number; missed: number };
export const chatSchema = z.object({ answer: z.string(), sources: z.array(z.string()) });
export type ChatAnswer = z.infer<typeof chatSchema>;

export function pdfValidation(name: string, size: number, header: string) {
  if (!/\.pdf$/i.test(name)) return 'Choose a file with a .pdf extension.';
  if (size > PDF_LIMIT) return 'The PDF must be 6 MB or smaller.';
  if (size < 5 || !header.startsWith('%PDF-')) return 'This file does not have a valid PDF header.';
  return null;
}

export function formatBytes(size: number) {
  if (size < 1000) return size + ' B';
  if (size < 1_000_000) return (size / 1000).toFixed(1) + ' KB';
  return (size / 1_000_000).toFixed(1) + ' MB';
}

export function noteSources(notes: string) {
  const pages: Source[] = [];
  let rest = notes.trim();
  while (rest.length) {
    let end = Math.min(rest.length, 3000);
    if (end !== rest.length) {
      const boundary = Math.max(rest.lastIndexOf('\n', end), rest.lastIndexOf(' ', end));
      if (boundary > 1800) end = boundary;
    }
    const number = pages.length + 1;
    pages.push({ id: 's' + number, label: 'Section ' + number, text: rest.slice(0, end).trim() });
    rest = rest.slice(end).trimStart();
  }
  return pages;
}

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function recentStudyDays(days: string[], today = utcDay()) {
  const seen = new Set(days);
  const date = new Date(today + 'T00:00:00Z');
  const names = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
  const labels = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(date);
    day.setUTCDate(day.getUTCDate() - 6 + index);
    const id = utcDay(day);
    return {
      id,
      name: names.format(day),
      label: labels.format(day),
      active: seen.has(id),
      today: id === today,
    };
  });
}

export function studyStreak(days: string[], today = utcDay()) {
  const seen = new Set(days);
  const day = new Date(today + 'T00:00:00Z');
  const step = () => day.setUTCDate(day.getUTCDate() - 1);
  if (!seen.has(utcDay(day))) step();
  let streak = 0;
  while (seen.has(utcDay(day))) {
    streak++;
    step();
  }
  return streak;
}

export function weakness(topic?: Topic) {
  return topic && topic.missed > 0 ? (topic.missed + 1) / (topic.missed + topic.correct + 2) : 0;
}

export function weightedQuiz(
  questions: Material['questions'],
  topics: Topic[],
  random = Math.random,
  count = 6,
) {
  const progress = new Map(topics.map((t) => [t.topic, t]));
  const pool = [...questions];
  const selected: Material['questions'] = [];
  const appearances = new Map<string, number>();
  while (pool.length && selected.length < count) {
    const weights = pool.map(
      (q) => (1 + 5 * weakness(progress.get(q.topic))) / (1 + (appearances.get(q.topic) ?? 0)),
    );
    let draw = random() * weights.reduce((a, b) => a + b, 0);
    const index = weights.findIndex((weight) => (draw -= weight) < 0);
    const [pick] = pool.splice(index < 0 ? pool.length - 1 : index, 1);
    appearances.set(pick.topic, (appearances.get(pick.topic) ?? 0) + 1);
    selected.push(pick);
  }
  return selected;
}

function terms(value: string) {
  const ignored = new Set(
    'what which does with from when where about would could this that have were into explain tell there their please and the for are how why you'.split(
      ' ',
    ),
  );
  return (value.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter(
    (word) => !ignored.has(word),
  );
}

export function findSources(question: string, sources: Source[], limit = 6) {
  const words = [...new Set(terms(question))];
  const candidates = sources.flatMap(
    (source) => source.text.match(/[\s\S]{1,2500}/g)?.map((text) => ({ ...source, text })) ?? [],
  );
  const tokens = candidates.map((c) => terms(c.text));
  const scores = words.map((word) =>
    Math.log(1 + candidates.length / (1 + tokens.filter((values) => values.includes(word)).length)),
  );
  const ranked = candidates
    .map((candidate, i) => {
      const score = words.reduce(
        (sum, word, j) =>
          sum + Math.min(3, tokens[i].filter((token) => token === word).length) * scores[j],
        0,
      );
      return { candidate, score };
    })
    .sort((a, b) => b.score - a.score);
  const ids = new Set<string>();
  return ranked
    .filter(({ candidate }) => {
      if (ids.has(candidate.id)) return false;
      ids.add(candidate.id);
      return true;
    })
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}
