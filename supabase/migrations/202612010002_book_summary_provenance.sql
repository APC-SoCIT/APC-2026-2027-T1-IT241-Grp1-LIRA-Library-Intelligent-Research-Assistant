begin;

alter table public.book_summaries
  add column summary_source text not null default 'unknown'
    check (summary_source in ('ai', 'librarian', 'unknown')),
  add column synopsis_source text not null default 'unknown'
    check (synopsis_source in ('ai', 'librarian', 'unknown'));

commit;
