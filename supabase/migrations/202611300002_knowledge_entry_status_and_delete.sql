begin;

alter table public.librarian_knowledge_entries
  add column status text not null default 'active'
  check (status in ('draft', 'active'));

grant delete on public.librarian_knowledge_entries to service_role;

commit;
