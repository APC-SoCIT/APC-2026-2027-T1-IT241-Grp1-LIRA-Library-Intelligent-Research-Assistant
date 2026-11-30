begin;

alter table public.book_summaries
  rename column brief_summary to synopsis;

commit;
