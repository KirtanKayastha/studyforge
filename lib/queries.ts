import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { configured } from './config';
import { database } from './supabase/server';
import type { Course, DocumentRow } from './study';

export const account = cache(async () => {
  if (!configured) return null;
  const db = await database();
  const { data } = await db.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { db, id: claims.sub, email: typeof claims.email === 'string' ? claims.email : null };
});

export async function requireAccount() {
  const user = await account();
  if (!user) redirect('/login');
  return user;
}

export async function getDocument(db: Awaited<ReturnType<typeof database>>, id: string) {
  const { data, error } = await db
    .from('documents')
    .select('*')
    .eq('id', id)
    .maybeSingle<DocumentRow>();
  if (error) throw new Error('Could not read the document.');
  return data;
}

export async function getCourse(db: Awaited<ReturnType<typeof database>>, id: string) {
  const { data, error } = await db
    .from('courses')
    .select('material,pages,generated_at')
    .eq('document_id', id)
    .maybeSingle<Course>();
  if (error) throw new Error('Could not read the course.');
  return data;
}
