create extension if not exists pgcrypto;

create table if not exists public.vocabularies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  word text not null check (char_length(trim(word)) between 1 and 120),
  meaning text not null check (char_length(trim(meaning)) between 1 and 500),
  phonetic text,
  audio_url text,
  audio_accent text check (audio_accent is null or audio_accent in ('en-US', 'en-GB')),
  example text,
  context_sentence text,
  source_url text,
  source_title text,
  source_domain text,
  notes text,
  tags text[] not null default '{}',
  collection_id uuid,
  status text not null default 'new' check (status in ('new', 'learning', 'mastered')),
  review_count integer not null default 0 check (review_count >= 0),
  review_interval_days integer not null default 0 check (review_interval_days >= 0),
  ease_factor numeric(4,2) not null default 2.50 check (ease_factor between 1.30 and 4.00),
  review_algorithm text not null default 'legacy' check (review_algorithm in ('legacy', 'fsrs')),
  fsrs_stability double precision,
  fsrs_difficulty double precision,
  fsrs_state integer not null default 0,
  fsrs_learning_steps integer not null default 0,
  fsrs_lapses integer not null default 0,
  next_review_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.vocabularies add column if not exists context_sentence text;
alter table public.vocabularies add column if not exists audio_url text;
alter table public.vocabularies add column if not exists audio_accent text;
alter table public.vocabularies drop constraint if exists vocabularies_audio_accent_check;
alter table public.vocabularies add constraint vocabularies_audio_accent_check
  check (audio_accent is null or audio_accent in ('en-US', 'en-GB'));
alter table public.vocabularies add column if not exists source_title text;
alter table public.vocabularies add column if not exists source_domain text;
alter table public.vocabularies add column if not exists notes text;
alter table public.vocabularies add column if not exists tags text[] not null default '{}';
alter table public.vocabularies add column if not exists collection_id uuid;
alter table public.vocabularies add column if not exists review_interval_days integer not null default 0;
alter table public.vocabularies add column if not exists ease_factor numeric(4,2) not null default 2.50;
alter table public.vocabularies add column if not exists review_algorithm text not null default 'legacy';
alter table public.vocabularies add column if not exists fsrs_stability double precision;
alter table public.vocabularies add column if not exists fsrs_difficulty double precision;
alter table public.vocabularies add column if not exists fsrs_state integer not null default 0;
alter table public.vocabularies add column if not exists fsrs_learning_steps integer not null default 0;
alter table public.vocabularies add column if not exists fsrs_lapses integer not null default 0;
alter table public.vocabularies add column if not exists next_review_at timestamptz not null default now();
alter table public.vocabularies add column if not exists last_reviewed_at timestamptz;

alter table public.vocabularies drop constraint if exists vocabularies_review_algorithm_check;
alter table public.vocabularies add constraint vocabularies_review_algorithm_check
  check (review_algorithm in ('legacy', 'fsrs'));

create table if not exists public.vocabulary_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists vocabulary_collections_user_name_unique_idx
  on public.vocabulary_collections (user_id, lower(name));

alter table public.vocabulary_collections enable row level security;

drop policy if exists "Users can read their own collections" on public.vocabulary_collections;
create policy "Users can read their own collections"
  on public.vocabulary_collections for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own collections" on public.vocabulary_collections;
create policy "Users can insert their own collections"
  on public.vocabulary_collections for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own collections" on public.vocabulary_collections;
create policy "Users can update their own collections"
  on public.vocabulary_collections for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own collections" on public.vocabulary_collections;
create policy "Users can delete their own collections"
  on public.vocabulary_collections for delete to authenticated
  using ((select auth.uid()) = user_id);

alter table public.vocabularies drop constraint if exists vocabularies_collection_id_fkey;
alter table public.vocabularies add constraint vocabularies_collection_id_fkey
  foreign key (collection_id) references public.vocabulary_collections(id) on delete set null;

create index if not exists vocabularies_user_created_idx
  on public.vocabularies (user_id, created_at desc);

create unique index if not exists vocabularies_user_word_unique_idx
  on public.vocabularies (user_id, lower(word));

create index if not exists vocabularies_user_next_review_idx
  on public.vocabularies (user_id, next_review_at);

create index if not exists vocabularies_tags_idx on public.vocabularies using gin (tags);
create index if not exists vocabularies_user_collection_idx
  on public.vocabularies (user_id, collection_id, created_at desc);

alter table public.vocabularies enable row level security;

drop policy if exists "Users can read their own vocabularies" on public.vocabularies;
create policy "Users can read their own vocabularies"
  on public.vocabularies for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own vocabularies" on public.vocabularies;
create policy "Users can insert their own vocabularies"
  on public.vocabularies for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (collection_id is null or exists (
      select 1 from public.vocabulary_collections
      where vocabulary_collections.id = collection_id
        and vocabulary_collections.user_id = (select auth.uid())
    ))
  );

drop policy if exists "Users can update their own vocabularies" on public.vocabularies;
create policy "Users can update their own vocabularies"
  on public.vocabularies for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (collection_id is null or exists (
      select 1 from public.vocabulary_collections
      where vocabulary_collections.id = collection_id
        and vocabulary_collections.user_id = (select auth.uid())
    ))
  );

drop policy if exists "Users can delete their own vocabularies" on public.vocabularies;
create policy "Users can delete their own vocabularies"
  on public.vocabularies for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.list_user_vocabulary_tags()
returns table(tag text, word_count bigint)
language sql
security invoker
set search_path = public
as $$
  select normalized_tag, count(*)
  from public.vocabularies vocabulary,
    lateral unnest(vocabulary.tags) as normalized_tag
  where vocabulary.user_id = auth.uid() and trim(normalized_tag) <> ''
  group by normalized_tag
  order by count(*) desc, normalized_tag asc;
$$;

revoke all on function public.list_user_vocabulary_tags() from public;
grant execute on function public.list_user_vocabulary_tags() to authenticated;

create table if not exists public.review_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  vocabulary_id uuid references public.vocabularies(id) on delete set null,
  word text not null check (char_length(trim(word)) between 1 and 120),
  activity_type text not null check (activity_type in ('review', 'quiz')),
  review_rating text check (review_rating in ('again', 'hard', 'good', 'easy')),
  quiz_mode text check (quiz_mode in ('word-meaning', 'meaning-word', 'listening', 'multiple-choice', 'fill-blank')),
  is_correct boolean not null,
  submitted_answer text,
  expected_answer text,
  answered_at timestamptz not null default now(),
  activity_date date not null default current_date,
  check (
    (activity_type = 'review' and review_rating is not null and quiz_mode is null)
    or (activity_type = 'quiz' and quiz_mode is not null and review_rating is null)
  )
);

create index if not exists review_history_user_answered_idx
  on public.review_history (user_id, answered_at desc);

create index if not exists review_history_user_activity_date_idx
  on public.review_history (user_id, activity_date desc);

alter table public.review_history enable row level security;

drop policy if exists "Users can read their own review history" on public.review_history;
create policy "Users can read their own review history"
  on public.review_history for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own review history" on public.review_history;
create policy "Users can insert their own review history"
  on public.review_history for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      vocabulary_id is null
      or exists (
        select 1 from public.vocabularies
        where vocabularies.id = vocabulary_id
          and vocabularies.user_id = (select auth.uid())
      )
    )
  );

create table if not exists public.daily_learning_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  correct_count integer not null default 0 check (correct_count >= 0 and correct_count <= attempt_count),
  review_count integer not null default 0 check (review_count >= 0),
  quiz_count integer not null default 0 check (quiz_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, activity_date)
);

alter table public.daily_learning_progress enable row level security;

drop policy if exists "Users can read their own daily progress" on public.daily_learning_progress;
create policy "Users can read their own daily progress"
  on public.daily_learning_progress for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own daily progress" on public.daily_learning_progress;
create policy "Users can insert their own daily progress"
  on public.daily_learning_progress for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own daily progress" on public.daily_learning_progress;
create policy "Users can update their own daily progress"
  on public.daily_learning_progress for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists public.learning_goals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_target integer not null default 10 check (daily_target between 1 and 200),
  updated_at timestamptz not null default now()
);

alter table public.learning_goals enable row level security;

drop policy if exists "Users can read their own learning goal" on public.learning_goals;
create policy "Users can read their own learning goal"
  on public.learning_goals for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own learning goal" on public.learning_goals;
create policy "Users can insert their own learning goal"
  on public.learning_goals for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own learning goal" on public.learning_goals;
create policy "Users can update their own learning goal"
  on public.learning_goals for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.record_learning_activity(
  p_vocabulary_id uuid,
  p_word text,
  p_activity_type text,
  p_is_correct boolean,
  p_activity_date date,
  p_review_rating text,
  p_quiz_mode text,
  p_submitted_answer text,
  p_expected_answer text
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  owned_vocabulary_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_activity_type not in ('review', 'quiz') then
    raise exception 'Invalid activity type';
  end if;

  select id into owned_vocabulary_id
  from public.vocabularies
  where id = p_vocabulary_id and user_id = current_user_id;

  insert into public.review_history (
    user_id, vocabulary_id, word, activity_type, review_rating, quiz_mode,
    is_correct, submitted_answer, expected_answer, activity_date
  ) values (
    current_user_id, owned_vocabulary_id, trim(p_word), p_activity_type,
    p_review_rating, p_quiz_mode, p_is_correct, p_submitted_answer,
    p_expected_answer, p_activity_date
  );

  insert into public.daily_learning_progress (
    user_id, activity_date, attempt_count, correct_count, review_count, quiz_count
  ) values (
    current_user_id, p_activity_date, 1, case when p_is_correct then 1 else 0 end,
    case when p_activity_type = 'review' then 1 else 0 end,
    case when p_activity_type = 'quiz' then 1 else 0 end
  )
  on conflict (user_id, activity_date) do update set
    attempt_count = daily_learning_progress.attempt_count + 1,
    correct_count = daily_learning_progress.correct_count + case when excluded.correct_count = 1 then 1 else 0 end,
    review_count = daily_learning_progress.review_count + excluded.review_count,
    quiz_count = daily_learning_progress.quiz_count + excluded.quiz_count,
    updated_at = now();
end;
$$;

revoke all on function public.record_learning_activity(uuid, text, text, boolean, date, text, text, text, text) from public;
grant execute on function public.record_learning_activity(uuid, text, text, boolean, date, text, text, text, text) to authenticated;

create table if not exists public.translation_cache (
  user_id uuid not null references auth.users(id) on delete cascade,
  word text not null check (char_length(trim(word)) between 1 and 120),
  context_hash text not null check (char_length(context_hash) = 64),
  meaning text not null check (char_length(trim(meaning)) between 1 and 500),
  provider text not null check (provider in ('openai', 'mymemory')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, word, context_hash)
);

create index if not exists translation_cache_expiry_idx
  on public.translation_cache (expires_at);

alter table public.translation_cache enable row level security;
grant select, insert, update, delete on public.translation_cache to service_role;

create table if not exists public.translation_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, window_start)
);

alter table public.translation_rate_limits enable row level security;
grant select, insert, update, delete on public.translation_rate_limits to service_role;

create or replace function public.consume_translation_quota(
  p_user_id uuid,
  p_request_limit integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_window timestamptz := date_trunc('minute', now());
  current_count integer;
begin
  if p_request_limit < 1 or p_request_limit > 1000 then
    raise exception 'Invalid request limit';
  end if;

  delete from public.translation_rate_limits
  where user_id = p_user_id
    and window_start < now() - interval '1 day';

  insert into public.translation_rate_limits (user_id, window_start, request_count)
  values (p_user_id, current_window, 1)
  on conflict (user_id, window_start) do update set
    request_count = translation_rate_limits.request_count + 1,
    updated_at = now()
  returning request_count into current_count;

  return current_count <= p_request_limit;
end;
$$;

revoke all on function public.consume_translation_quota(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_translation_quota(uuid, integer) to service_role;

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  translation_mode text not null default 'free_vi'
    check (translation_mode in ('contextual_ai', 'free_vi', 'english_dictionary')),
  pronunciation_accent text not null default 'en-US'
    check (pronunciation_accent in ('en-US', 'en-GB')),
  pronunciation_source text not null default 'audio_url'
    check (pronunciation_source in ('audio_url', 'web_speech')),
  daily_reminder_enabled boolean not null default false,
  daily_reminder_time text not null default '20:00'
    check (daily_reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ui_style text not null default 'classic'
    check (ui_style in ('classic', 'liquid_glass')),
  color_palette text not null default 'forest'
    check (color_palette in ('forest', 'ocean', 'sunset', 'violet')),
  color_scheme text not null default 'light'
    check (color_scheme in ('light', 'dark', 'system')),
  site_access_mode text not null default 'all'
    check (site_access_mode in ('all', 'include', 'exclude')),
  site_list text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_profiles alter column translation_mode set default 'free_vi';
alter table public.user_profiles add column if not exists pronunciation_accent text not null default 'en-US';
alter table public.user_profiles add column if not exists pronunciation_source text not null default 'audio_url';
alter table public.user_profiles add column if not exists daily_reminder_enabled boolean not null default false;
alter table public.user_profiles add column if not exists daily_reminder_time text not null default '20:00';
alter table public.user_profiles add column if not exists ui_style text not null default 'classic';
alter table public.user_profiles add column if not exists color_palette text not null default 'forest';
alter table public.user_profiles add column if not exists color_scheme text not null default 'light';
alter table public.user_profiles add column if not exists site_access_mode text not null default 'all';
alter table public.user_profiles add column if not exists site_list text[] not null default '{}';
alter table public.user_profiles drop constraint if exists user_profiles_pronunciation_accent_check;
alter table public.user_profiles add constraint user_profiles_pronunciation_accent_check
  check (pronunciation_accent in ('en-US', 'en-GB'));

alter table public.user_profiles drop constraint if exists user_profiles_pronunciation_source_check;
alter table public.user_profiles add constraint user_profiles_pronunciation_source_check
  check (pronunciation_source in ('audio_url', 'web_speech'));

alter table public.user_profiles drop constraint if exists user_profiles_daily_reminder_time_check;
alter table public.user_profiles add constraint user_profiles_daily_reminder_time_check
  check (daily_reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

alter table public.user_profiles drop constraint if exists user_profiles_ui_style_check;
alter table public.user_profiles add constraint user_profiles_ui_style_check
  check (ui_style in ('classic', 'liquid_glass'));

alter table public.user_profiles drop constraint if exists user_profiles_color_palette_check;
alter table public.user_profiles add constraint user_profiles_color_palette_check
  check (color_palette in ('forest', 'ocean', 'sunset', 'violet'));

alter table public.user_profiles drop constraint if exists user_profiles_color_scheme_check;
alter table public.user_profiles add constraint user_profiles_color_scheme_check
  check (color_scheme in ('light', 'dark', 'system'));

alter table public.user_profiles drop constraint if exists user_profiles_site_access_mode_check;
alter table public.user_profiles add constraint user_profiles_site_access_mode_check
  check (site_access_mode in ('all', 'include', 'exclude'));

alter table public.user_profiles enable row level security;

drop policy if exists "Users can read their own profile" on public.user_profiles;
create policy "Users can read their own profile"
  on public.user_profiles for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own profile" on public.user_profiles;
create policy "Users can insert their own profile"
  on public.user_profiles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own profile" on public.user_profiles;
create policy "Users can update their own profile"
  on public.user_profiles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
