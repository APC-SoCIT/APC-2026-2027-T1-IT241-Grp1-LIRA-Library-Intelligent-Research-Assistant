begin;

alter table public.book_summaries
  drop constraint if exists book_summaries_status_check,
  add constraint book_summaries_status_check
    check (status in ('generating', 'pending_review', 'generated', 'approved', 'rejected', 'failed'));

update public.book_summaries
set summary_source = case
      when summary is not null and summary_source = 'unknown' and reviewed_by is null then 'ai'
      else summary_source
    end,
    synopsis_source = case
      when synopsis is not null and synopsis_source = 'unknown' and reviewed_by is null then 'ai'
      else synopsis_source
    end,
    status = 'generated',
    updated_at = clock_timestamp()
where status = 'pending_review';

create or replace function public.claim_book_summary_generation(
  p_book_id bigint,
  p_resource_id text,
  p_source_hash text,
  p_book_title text,
  p_source_language text,
  p_user_id uuid,
  p_generation_token uuid,
  p_daily_limit integer,
  p_usage_cost integer
)
returns setof public.book_summaries
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_summary public.book_summaries;
  inserted_summary boolean;
  used_count integer;
begin
  insert into public.book_summaries (
    book_id, resource_id, source_hash, book_title, source_language, generated_by, generation_token
  ) values (
    p_book_id, p_resource_id, p_source_hash, p_book_title, coalesce(nullif(p_source_language, ''), 'und'),
    p_user_id, p_generation_token
  )
  on conflict (book_id, resource_id, source_hash) do nothing
  returning * into current_summary;

  inserted_summary := found;

  if not inserted_summary then
    select * into current_summary
    from public.book_summaries
    where book_id = p_book_id
      and resource_id = p_resource_id
      and source_hash = p_source_hash
    for update;

    if current_summary.status in ('generated', 'pending_review', 'approved')
      and nullif(btrim(current_summary.summary), '') is not null then
      return next current_summary;
      return;
    end if;

    if current_summary.status = 'generating'
      and current_summary.generation_started_at > clock_timestamp() - interval '30 minutes' then
      return next current_summary;
      return;
    end if;
  end if;

  if p_usage_cost is null or p_usage_cost < 1 or p_usage_cost > p_daily_limit then
    raise exception 'Daily summary generation limit reached.'
      using errcode = 'P0001';
  end if;

  insert into public.book_summary_generation_usage (user_id, usage_date, generation_count)
  values (p_user_id, (clock_timestamp() at time zone 'UTC')::date, p_usage_cost)
  on conflict (user_id, usage_date) do update
    set generation_count = public.book_summary_generation_usage.generation_count + p_usage_cost,
        updated_at = clock_timestamp()
    where public.book_summary_generation_usage.generation_count + p_usage_cost <= p_daily_limit
  returning generation_count into used_count;

  if used_count is null then
    raise exception 'Daily summary generation limit reached.'
      using errcode = 'P0001';
  end if;

  if not inserted_summary then
    update public.book_summaries
    set book_title = p_book_title,
        source_language = coalesce(nullif(p_source_language, ''), 'und'),
        summary = null,
        status = 'generating',
        generated_by = p_user_id,
        generation_token = p_generation_token,
        generated_at = clock_timestamp(),
        generation_started_at = clock_timestamp(),
        reviewed_by = null,
        reviewed_at = null,
        reviewer_note = null,
        updated_at = clock_timestamp()
    where id = current_summary.id
    returning * into current_summary;
  end if;

  return next current_summary;
end;
$$;

commit;
