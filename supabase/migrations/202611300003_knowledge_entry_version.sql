begin;

alter table public.librarian_knowledge_entries
  add column version integer not null default 1
  check (version >= 1);

create or replace function public.touch_librarian_knowledge_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = clock_timestamp();
  new.version = old.version + 1;
  return new;
end;
$$;

commit;
