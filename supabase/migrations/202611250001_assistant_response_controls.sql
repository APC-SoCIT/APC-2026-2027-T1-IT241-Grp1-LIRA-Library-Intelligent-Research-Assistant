  begin;

  create table public.assistant_settings (
    id smallint primary key default 1 check (id = 1),
    answer_style text not null default 'brief'
      check (answer_style in ('brief', 'standard', 'detailed')),
    updated_by uuid references auth.users(id) on delete set null,
    updated_at timestamptz not null default now()
  );

  insert into public.assistant_settings (id, answer_style)
  values (1, 'brief');

  create table public.assistant_feedback (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    response_id uuid not null,
    source text not null check (source in ('faq', 'summary')),
    reason text not null check (reason in ('too_long', 'not_helpful')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, response_id, source)
  );

  create index assistant_feedback_source_reason_idx
    on public.assistant_feedback (source, reason);

  alter table public.assistant_settings enable row level security;
  alter table public.assistant_feedback enable row level security;
  revoke all on public.assistant_settings, public.assistant_feedback from public, anon, authenticated;
  grant select, insert, update on public.assistant_settings to service_role;
  grant select, insert, update on public.assistant_feedback to service_role;

  create function public.assistant_feedback_counts()
  returns table(source text, reason text, total bigint)
  language sql
  stable
  security invoker
  set search_path = ''
  as $$
    select feedback.source, feedback.reason, count(*)::bigint
    from public.assistant_feedback as feedback
    group by feedback.source, feedback.reason
    order by feedback.source, feedback.reason;
  $$;

  revoke all on function public.assistant_feedback_counts() from public, anon, authenticated;
  grant execute on function public.assistant_feedback_counts() to service_role;

  alter table public.book_summaries
    add column brief_summary text
    check (brief_summary is null or char_length(brief_summary) <= 1200);

  commit;
