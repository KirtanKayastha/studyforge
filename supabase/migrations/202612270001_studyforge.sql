-- Run in a Supabase project. All application rows and files are private by default.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  kind text not null check (kind in ('pdf', 'notes')),
  filename text,
  storage_path text unique,
  bytes integer,
  notes text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check ((kind = 'pdf' and filename is not null and char_length(filename) <= 255
          and notes is null and bytes is not null and bytes between 5 and 6000000
          and storage_path is not null and storage_path like user_id::text || '/%.pdf')
      or (kind = 'notes' and filename is null and storage_path is null and bytes is null
          and notes is not null and char_length(notes) between 20 and 40000))
);
create index documents_owner_created on public.documents (user_id, created_at desc, id desc);

create table public.courses (
  document_id uuid primary key,
  user_id uuid not null default auth.uid(),
  material jsonb not null,
  pages jsonb not null,
  generated_at timestamptz not null default now(),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete cascade
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  user_id uuid not null default auth.uid(),
  question_ids text[] not null check (cardinality(question_ids) between 1 and 8),
  result jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete cascade
);
create index attempts_owner_completed on public.quiz_attempts (user_id, completed_at desc);

create table public.topic_progress (
  document_id uuid not null,
  user_id uuid not null,
  topic text not null,
  correct integer not null default 0,
  missed integer not null default 0,
  primary key (document_id, topic),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete cascade
);
create index topic_progress_owner on public.topic_progress (user_id);

create table public.study_days (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  primary key (user_id, day)
);

create table public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  generation_count integer not null default 0,
  chat_count integer not null default 0,
  primary key (user_id, day)
);

alter table public.documents enable row level security;
alter table public.courses enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.topic_progress enable row level security;
alter table public.study_days enable row level security;
alter table public.ai_usage enable row level security;

revoke all on public.documents, public.courses, public.quiz_attempts, public.topic_progress, public.study_days, public.ai_usage from anon, authenticated;
grant select, insert on public.documents to authenticated;
grant select, insert on public.courses to authenticated;
grant select, insert (document_id, question_ids) on public.quiz_attempts to authenticated;
grant select on public.topic_progress, public.study_days to authenticated;
create policy documents_select on public.documents for select to authenticated using ((select auth.uid()) = user_id);
create policy documents_insert on public.documents for insert to authenticated with check ((select auth.uid()) = user_id);
create policy courses_select on public.courses for select to authenticated using ((select auth.uid()) = user_id);
create policy courses_insert on public.courses for insert to authenticated with check ((select auth.uid()) = user_id);
create policy attempts_select on public.quiz_attempts for select to authenticated using ((select auth.uid()) = user_id);
create policy attempts_insert on public.quiz_attempts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy topics_select on public.topic_progress for select to authenticated using ((select auth.uid()) = user_id);
create policy days_select on public.study_days for select to authenticated using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studyforge-pdfs', 'studyforge-pdfs', false, 6000000, array['application/pdf']);

create policy pdfs_select on storage.objects for select to authenticated using (
  bucket_id = 'studyforge-pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy pdfs_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'studyforge-pdfs' and storage.extension(name) = 'pdf'
  and array_length(storage.foldername(name), 1) = 1
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy pdfs_cleanup on storage.objects for delete to authenticated using (
  bucket_id = 'studyforge-pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (select 1 from public.documents d where d.storage_path = name)
);

create function public.mark_study_day() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.study_days values (auth.uid(), timezone('UTC', now())::date) on conflict do nothing;
end;
$$;

create function public.take_ai_slot(request_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  today date := timezone('UTC', now())::date;
  allowed boolean;
begin
  if caller is null then raise exception 'Authentication required'; end if;
  if request_kind = 'generation' then
    insert into public.ai_usage as usage (user_id, day, generation_count) values (caller, today, 1)
      on conflict (user_id, day) do update set generation_count = usage.generation_count + 1
      where usage.generation_count < 8 returning true into allowed;
  elsif request_kind = 'chat' then
    insert into public.ai_usage as usage (user_id, day, chat_count) values (caller, today, 1)
      on conflict (user_id, day) do update set chat_count = usage.chat_count + 1
      where usage.chat_count < 40 returning true into allowed;
  else
    raise exception 'Unknown AI action';
  end if;
  return coalesce(allowed, false);
end;
$$;

-- Lock the owned attempt, grade against saved questions, and update mastery in one transaction.
create function public.submit_quiz(attempt_id uuid, selections jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attempt public.quiz_attempts%rowtype;
  question_bank jsonb;
  question jsonb;
  question_id text;
  selection integer;
  is_correct boolean;
  score integer := 0;
  details jsonb := '[]'::jsonb;
  outcome jsonb;
begin
  select * into attempt from public.quiz_attempts
    where id = attempt_id and user_id = auth.uid() for update;
  if not found then raise exception 'Quiz not found'; end if;
  if attempt.completed_at is not null then return attempt.result; end if;
  if selections is null or jsonb_typeof(selections) <> 'object'
     or (select count(*) from jsonb_object_keys(selections)) <> cardinality(attempt.question_ids)
     or cardinality(attempt.question_ids) <> (select count(distinct id) from unnest(attempt.question_ids) as q(id)) then
    raise exception 'Answer every question once';
  end if;
  select material->'questions' into question_bank from public.courses
    where document_id = attempt.document_id and user_id = attempt.user_id;
  foreach question_id in array attempt.question_ids loop
    select value into question from jsonb_array_elements(question_bank) as q(value) where value->>'id' = question_id;
    if question is null or (selections->>question_id) is null or (selections->>question_id) !~ '^[0-3]$' then
      raise exception 'Invalid quiz answer';
    end if;
    selection := (selections->>question_id)::integer;
    is_correct := selection = (question->>'correctIndex')::integer;
    if is_correct then score := score + 1; end if;
    insert into public.topic_progress as progress (document_id, user_id, topic, correct, missed)
      values (attempt.document_id, attempt.user_id, question->>'topic', is_correct::integer, (not is_correct)::integer)
      on conflict (document_id, topic) do update
      set correct = progress.correct + excluded.correct, missed = progress.missed + excluded.missed;
    details := details || jsonb_build_array(jsonb_build_object(
      'id', question_id, 'selected', selection, 'correctIndex', (question->>'correctIndex')::integer,
      'explanation', question->>'explanation', 'source', question->'source', 'topic', question->>'topic'
    ));
  end loop;
  outcome := jsonb_build_object('score', score, 'total', cardinality(attempt.question_ids), 'details', details);
  update public.quiz_attempts set result = outcome, completed_at = now() where id = attempt.id;
  perform public.mark_study_day();
  return outcome;
end;
$$;

revoke all on function public.mark_study_day(), public.take_ai_slot(text), public.submit_quiz(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.mark_study_day(), public.take_ai_slot(text), public.submit_quiz(uuid, jsonb) to authenticated;
