-- Demo platform · default brand and certificate numbers.
-- The brand is only a default: the teacher changes it in Settings, and every page reads it from there.
alter table demo.settings alter column brand set default 'DEMO AKADEMIYA';

create or replace function demo._certno(p_map uuid, p_sid text) returns text
language sql immutable set search_path = '' as $$
  select 'S-' || upper(substr(md5(p_map::text || ':' || p_sid), 1, 8))
$$;
