'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { configured } from '@/lib/config';
import { database } from '@/lib/supabase/server';
import { account, getCourse, getDocument } from '@/lib/queries';
import { ask, generate, type ChatTurn } from '@/lib/ai';
import { extractPdf } from '@/lib/pdf';
import {
  noteSources,
  PDF_BUCKET,
  PDF_LIMIT,
  weightedQuiz,
  type QuizQuestion,
  type QuizResult,
  type Topic,
} from '@/lib/study';

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
const uuid = z.uuid();
const unavailable = 'Something went wrong. Please try again.';
const expired = 'Your session has expired. Sign in again to continue.';

export async function requestCode(input: string) {
  if (!configured) return { error: 'Connect Supabase before signing in.' };
  const email = emailSchema.safeParse(input);
  if (!email.success) return { error: 'Enter a valid email address.' };
  const db = await database();
  const { error } = await db.auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: true },
  });
  if (!error) return { email: email.data };
  return {
    error:
      error.status === 429
        ? 'Too many requests. Wait a minute before sending another code.'
        : 'Could not send a code. Check the address and try again.',
  };
}

export async function verifyCode(input: string, token: string) {
  if (!configured) return { error: 'Connect Supabase before signing in.' };
  const email = emailSchema.safeParse(input);
  if (!email.success || !/^\d{6,10}$/.test(token))
    return { error: 'Enter the code from your email.' };
  const db = await database();
  const { error } = await db.auth.verifyOtp({ email: email.data, token, type: 'email' });
  if (error) return { error: 'That code is invalid or expired. You can request a new one.' };
  revalidatePath('/', 'layout');
  redirect('/dashboard');
}

export async function signOut() {
  if (configured) await (await database()).auth.signOut({ scope: 'local' });
  revalidatePath('/', 'layout');
  redirect('/login');
}

export async function generateCourse(id: string) {
  const user = await account();
  if (!user) return { error: expired };
  if (!uuid.safeParse(id).success) return { error: 'Source not found.' };
  if (!process.env.OPENAI_API_KEY)
    return { error: 'Set OPENAI_API_KEY in .env.local and restart StudyForge to enable AI.' };
  try {
    const document = await getDocument(user.db, id);
    if (!document) return { error: 'Source not found.' };
    if (await getCourse(user.db, id)) return { ok: true };
    const { data: allowed, error: limitError } = await user.db.rpc('take_ai_slot', {
      request_kind: 'generation',
    });
    if (limitError) return { error: unavailable };
    if (!allowed)
      return {
        error: 'You’ve reached today’s course generation limit. Try again after midnight UTC.',
      };
    let pages;
    if (document.kind === 'notes') pages = noteSources(document.notes ?? '');
    else {
      const { data, error } = await user.db.storage
        .from(PDF_BUCKET)
        .download(document.storage_path!);
      if (error || !data || data.size > PDF_LIMIT)
        return { error: 'The original PDF could not be read.' };
      try {
        pages = await extractPdf(new Uint8Array(await data.arrayBuffer()));
      } catch (e) {
        const message = e instanceof Error ? e.message : '';
        return {
          error: /^(Use a PDF|This PDF)/.test(message)
            ? message
            : 'This PDF could not be opened. Try an unlocked PDF with selectable text.',
        };
      }
    }
    let material;
    try {
      material = await generate(document.title, pages);
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      console.error('StudyForge generation failed', e instanceof Error ? e.name : 'UnknownError');
      return {
        error: message.startsWith('The model')
          ? message
          : 'The AI service could not generate your course. Check the API configuration or try again.',
      };
    }
    const { error } = await user.db.from('courses').insert({ document_id: id, material, pages });
    if (error && error.code !== '23505') return { error: unavailable };
    revalidatePath('/library/' + id);
    revalidatePath('/library');
    revalidatePath('/dashboard');
    return { ok: true };
  } catch {
    return { error: unavailable };
  }
}

const requestSchema = z.object({
  question: z.string().trim().min(2).max(700),
  history: z
    .array(z.object({ question: z.string().max(700), answer: z.string().max(4000) }))
    .max(4),
});

export async function askStudy(id: string, question: string, history: ChatTurn[]) {
  const user = await account();
  if (!user) return { error: expired };
  const request = requestSchema.safeParse({ question, history });
  if (!uuid.safeParse(id).success || !request.success)
    return { error: 'Enter a question between 2 and 700 characters.' };
  if (!process.env.OPENAI_API_KEY)
    return { error: 'AI is unavailable until an OpenAI API key is configured.' };
  try {
    const course = await getCourse(user.db, id);
    if (!course) return { error: 'Generate a course before asking a question.' };
    const { data, error } = await user.db.rpc('take_ai_slot', { request_kind: 'chat' });
    if (error) return { error: unavailable };
    if (!data) return { error: 'You’ve reached today’s chat limit. Try again after midnight UTC.' };
    const reply = await ask(request.data.question, request.data.history, course.pages);
    await user.db.rpc('mark_study_day');
    revalidatePath('/dashboard');
    return { reply };
  } catch {
    return { error: 'The AI service could not answer just now. Try again.' };
  }
}

export async function startQuiz(id: string) {
  const user = await account();
  if (!user) return { error: expired };
  if (!uuid.safeParse(id).success) return { error: 'Source not found.' };
  try {
    const course = await getCourse(user.db, id);
    if (!course?.material.questions.length)
      return { error: 'Generate a course before starting a quiz.' };
    const { data: topics, error: topicsError } = await user.db
      .from('topic_progress')
      .select('topic,correct,missed')
      .eq('document_id', id)
      .returns<Topic[]>();
    if (topicsError) return { error: unavailable };
    const selected = weightedQuiz(course.material.questions, topics ?? []);
    const { data, error } = await user.db
      .from('quiz_attempts')
      .insert({ document_id: id, question_ids: selected.map((q) => q.id) })
      .select('id')
      .single();
    if (error || !data) return { error: unavailable };
    const questions: QuizQuestion[] = selected.map(({ id, prompt, options, topic }) => ({
      id,
      prompt,
      options,
      topic,
    }));
    return { attempt: { id: data.id as string, questions } };
  } catch {
    return { error: unavailable };
  }
}

export async function finishQuiz(id: string, selections: Record<string, number>) {
  const user = await account();
  if (!user) return { error: expired };
  if (
    !uuid.safeParse(id).success ||
    !z.record(z.string().regex(/^q\d{1,3}$/), z.number().int().min(0).max(3)).safeParse(selections)
      .success
  )
    return { error: 'Please answer every question.' };
  const { data, error } = await user.db.rpc('submit_quiz', { attempt_id: id, selections });
  if (error || !data) return { error: 'We couldn’t save this quiz. Try submitting again.' };
  revalidatePath('/dashboard');
  return { result: data as QuizResult };
}

export async function recordReview(id: string) {
  const user = await account();
  if (!user || !uuid.safeParse(id).success) return false;
  try {
    if (!(await getDocument(user.db, id))) return false;
    const { error } = await user.db.rpc('mark_study_day');
    if (error) return false;
    revalidatePath('/dashboard');
    return true;
  } catch {
    return false;
  }
}
