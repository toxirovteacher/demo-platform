-- Demo platform · full learning platform: students' own passwords, guests, materials, journey maps,
-- progress + XP, practice results, visits/streaks/gifts and the teacher's monitoring views.
-- Same rule as before: RLS on, no policies; only these checked functions touch the data.

-- ---------------------------------------------------------------- old PIN sign-in goes away
drop function if exists demo.student_login(text, text);
drop function if exists demo.t_student_reset_pin(uuid, text);
drop function if exists demo.t_settings_save(uuid, text, text, boolean);
drop function if exists demo.t_settings(uuid);
drop function if exists demo.t_students(uuid);
drop function if exists demo.t_students_add(uuid, jsonb);
drop function if exists demo.app_info();
delete from demo.sessions where role = 'student';

-- ---------------------------------------------------------------- students + settings
alter table demo.students drop column if exists pin_hash;
alter table demo.students drop constraint if exists students_id_check;
alter table demo.students add constraint students_id_check check (id ~ '^([1-9][0-9]{4}|G[0-9]{4})$');
alter table demo.students
  add column if not exists pw_hash text,
  add column if not exists phone text,
  add column if not exists kind text not null default 'student',
  add column if not exists guest_until timestamptz,
  add column if not exists avatar text not null default 'a1',
  add column if not exists last_seen timestamptz;
alter table demo.students add constraint students_kind_check check (kind in ('student', 'guest'));
alter table demo.students add constraint students_phone_check check (phone is null or phone ~ '^[0-9]{9}$');
alter table demo.students add constraint students_avatar_check check (avatar ~ '^(a([1-9]|1[0-2])|g[1-5])$');
create unique index if not exists students_guest_phone on demo.students(phone) where kind = 'guest';

alter table demo.settings
  add column if not exists guest_code text,
  add column if not exists contact_phone text,
  add column if not exists contact_tg text,
  add column if not exists contact_addr text,
  add column if not exists photo text,
  add column if not exists about text;

-- ---------------------------------------------------------------- content + progress
create table demo.materials (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  title text not null,
  area int not null default 0 check (area between 0 and 12),         -- 0 = mock exams, 1-12 = the sections named in settings
  role text not null default 'study' check (role in ('study', 'landing')),
  note text not null default '',
  banner text not null default 'emerald',
  content jsonb not null,                                             -- {sections:[...]} incl. answers (never sent raw)
  steps jsonb not null default '[]',                                  -- default journey [{t, x}]
  xp int not null default 10 check (xp between 1 and 200),
  status text not null default 'draft' check (status in ('draft', 'approved')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create table demo.maps (
  id uuid primary key default gen_random_uuid(),
  material text references demo.materials(id) on delete set null,
  title text not null check (length(btrim(title)) between 2 and 80),
  note text not null default '',
  area int not null default 0 check (area between 0 and 12),
  banner text not null default 'emerald',
  steps jsonb not null check (jsonb_typeof(steps) = 'array'),         -- [{t, m, x, k}]
  xp int not null default 10 check (xp between 1 and 200),
  groups text[] not null default '{}',
  everyone boolean not null default false,
  hidden boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create table demo.progress (
  student_id text not null references demo.students(id) on delete cascade,
  map_id uuid not null references demo.maps(id) on delete cascade,
  step int not null,
  opened_at timestamptz,
  done_at timestamptz,
  info text,
  primary key (student_id, map_id, step)
);
create table demo.attempts (
  id uuid primary key,
  student_id text not null references demo.students(id) on delete cascade,
  material text, section text, map_id uuid, step int,
  kind text not null default 'exercise' check (kind in ('exercise', 'cards', 'mock')),
  score int not null, total int not null check (total > 0 and score between 0 and total),
  answers jsonb not null default '[]',
  secs int,
  created_at timestamptz not null default now()
);
create index attempts_student_idx on demo.attempts(student_id, created_at desc);
create index attempts_time_idx on demo.attempts(created_at desc);
create table demo.visits (
  student_id text not null references demo.students(id) on delete cascade,
  day date not null,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  n int not null default 1,
  primary key (student_id, day)
);
create index visits_day_idx on demo.visits(day);
create table demo.gifts (
  student_id text not null references demo.students(id) on delete cascade,
  streak int not null, xp int not null,
  created_at timestamptz not null default now(),
  primary key (student_id, streak)
);
alter table demo.materials enable row level security;
alter table demo.maps enable row level security;
alter table demo.progress enable row level security;
alter table demo.attempts enable row level security;
alter table demo.visits enable row level security;
alter table demo.gifts enable row level security;
revoke all on demo.materials, demo.maps, demo.progress, demo.attempts, demo.visits, demo.gifts from anon, authenticated;

-- ---------------------------------------------------------------- helpers
create function demo._today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Tashkent')::date $$;

-- p_max failures on one key lock it for 15 minutes
create function demo._fail(p_k text, p_max int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into demo.login_attempts(k, fails) values (p_k, 1)
  on conflict (k) do update set fails = demo.login_attempts.fails + 1;
  update demo.login_attempts set locked_until = now() + interval '15 minutes', fails = 0 where k = p_k and fails >= p_max;
end $$;

-- unknown IDs are counted per hour for everyone together, so nobody can walk through the ID space
create function demo._scan_fail() returns void
language plpgsql security definer set search_path = '' as $$
declare v_k text := 'scan:' || to_char(now(), 'YYYYMMDDHH24'); v_n int;
begin
  insert into demo.login_attempts(k, fails) values (v_k, 1)
  on conflict (k) do update set fails = demo.login_attempts.fails + 1 returning fails into v_n;
  if v_n >= 40 then
    insert into demo.login_attempts(k, fails, locked_until) values ('scan', 0, now() + interval '15 minutes')
    on conflict (k) do update set locked_until = now() + interval '15 minutes';
  end if;
  delete from demo.login_attempts a where a.k like 'scan:%' and a.k < 'scan:' || to_char(now() - interval '3 hours', 'YYYYMMDDHH24');
end $$;

-- answers are compared after this: lower case, no apostrophes or quotes, single spaces, no end punctuation
create function demo._norm(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(translate(lower(coalesce(t, '')), '‘’ʻʼ`´''«»“”"', ''), '\s+', ' ', 'g'), ' .,;:!?')
$$;

create function demo._easy_pw(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p ~ '^(\d)\1+$' or p ~ '^(\d\d)\1+$' or p ~ '^(\d\d\d)\1+$' or p ~ '^(\d\d\d\d)\1+$'
      or position(p in '0123456789012') > 0 or position(p in '9876543210987') > 0
      or p in ('2580', '0852', '1122', '112233', '11223344', '1004', '2468', '13579', '1357', '0101', '1010', '6969', '7777777')
      or (length(p) = 4 and p ~ '^(19|20)\d\d$')
$$;

create function demo._short(p_name text) returns text
language sql immutable set search_path = '' as $$
  select case when position(' ' in btrim(p_name)) = 0 then btrim(p_name)
              else split_part(btrim(p_name), ' ', 1) || ' ' || left(split_part(btrim(p_name), ' ', 2), 1) || '.' end
$$;

create function demo._xp(p_sid text) returns int
language sql stable set search_path = '' as $$
  select (coalesce((select sum(m.xp) from demo.progress p join demo.maps m on m.id = p.map_id
                     where p.student_id = p_sid and p.done_at is not null and p.step < jsonb_array_length(m.steps)), 0)
        + coalesce((select sum(g.xp) from demo.gifts g where g.student_id = p_sid), 0))::int
$$;

create function demo._streak(p_sid text) returns jsonb
language sql stable set search_path = '' as $$
  with d as (select v.day from demo.visits v where v.student_id = p_sid),
       g as (select d.day, d.day - (row_number() over (order by d.day))::int as grp from d),
       r as (select max(g.day) as e, count(*)::int as n from g group by g.grp),
       t as (select demo._today() as td)
  select jsonb_build_object(
    'cur', coalesce((select r.n from r, t where r.e >= t.td - 1 order by r.e desc limit 1), 0),
    'best', coalesce((select max(r.n) from r), 0),
    'total', (select count(*) from d),
    'week', (select count(*) from d, t where d.day >= date_trunc('week', t.td)::date),
    'today', exists (select 1 from d, t where d.day = t.td))
$$;

create function demo._gifts(p_sid text, p_best int) returns void
language plpgsql set search_path = '' as $$
declare v_t int[] := array[3, 7, 14, 30, 60]; v_x int[] := array[5, 10, 15, 20, 30]; i int;
begin
  for i in 1..5 loop
    if p_best >= v_t[i] then
      insert into demo.gifts(student_id, streak, xp) values (p_sid, v_t[i], v_x[i]) on conflict do nothing;
    end if;
  end loop;
end $$;

-- a map is visible when it is not hidden and is published to everyone or to the student's group
create function demo._visible(p_hidden boolean, p_everyone boolean, p_groups text[], p_kind text, p_group text) returns boolean
language sql immutable set search_path = '' as $$
  select not p_hidden and (p_everyone or (p_kind = 'student' and p_group = any(p_groups)))
$$;

create function demo._certno(p_map uuid, p_sid text) returns text
language sql immutable set search_path = '' as $$
  select 'MMR-' || upper(substr(md5(p_map::text || ':' || p_sid), 1, 8))
$$;

-- what the browser gets: mock questions lose their answers, explanations and sources
create function demo._public_content(p_content jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(p_content, '{sections}', coalesce((
    select jsonb_agg(case when e.sec->>'kind' = 'mock'
             then jsonb_set(e.sec, '{questions}', coalesce((select jsonb_agg(q.v - 'answer' - 'accept' - 'why' - 'src' - 'ref' order by q.o)
                                                           from jsonb_array_elements(e.sec->'questions') with ordinality q(v, o)), '[]'::jsonb))
             else e.sec end order by e.o)
      from jsonb_array_elements(p_content->'sections') with ordinality e(sec, o)), '[]'::jsonb))
$$;

create function demo._student(p_token uuid) returns demo.students
language plpgsql stable security definer set search_path = '' as $$
declare v_sid text; s demo.students;
begin
  v_sid := demo._auth(p_token, 'student');
  select * into s from demo.students where id = v_sid;
  if s.kind = 'guest' and s.guest_until < now() then raise exception 'auth'; end if;
  return s;
end $$;

create function demo._can_open(p_kind text, p_group text, p_material text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from demo.maps m where demo._visible(m.hidden, m.everyone, m.groups, p_kind, p_group)
                   and m.steps @> jsonb_build_array(jsonb_build_object('m', p_material)))
$$;

-- ---------------------------------------------------------------- student + guest sign-in
create function demo.s_login(p_id text, p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; v_id text := upper(btrim(coalesce(p_id, ''))); v_k text; tok uuid;
begin
  v_k := 'p:' || left(v_id, 8);
  if demo._locked(v_k) then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into s from demo.students where id = v_id and active and kind = 'student';
  if not found then
    perform extensions.crypt('0000', extensions.gen_salt('bf', 6));
    perform demo._scan_fail();
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  if s.pw_hash is null then
    if demo._locked('scan') then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
    return jsonb_build_object('ok', false, 'err', 'set_password', 'name', demo._short(s.full_name));
  end if;
  if extensions.crypt(coalesce(p_password, ''), s.pw_hash) <> s.pw_hash then
    perform demo._fail(v_k, 5);
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  delete from demo.login_attempts where k = v_k;
  delete from demo.sessions where expires_at < now();
  insert into demo.sessions(role, student_id, expires_at) values ('student', s.id, now() + interval '100 years') returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'id', s.id, 'name', s.full_name, 'group', s.group_name, 'kind', s.kind);
end $$;

-- first screen of sign-in: does this ID still need a password? (no failure counted for real accounts)
create function demo.s_check(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; v_id text := upper(btrim(coalesce(p_id, '')));
begin
  if demo._locked('p:' || left(v_id, 8)) then return jsonb_build_object('state', 'locked'); end if;
  select * into s from demo.students where id = v_id and active and kind = 'student';
  if not found then perform demo._scan_fail(); return jsonb_build_object('state', 'unknown'); end if;
  if s.pw_hash is null then
    if demo._locked('scan') then return jsonb_build_object('state', 'locked'); end if;
    return jsonb_build_object('state', 'new', 'name', demo._short(s.full_name));
  end if;
  return jsonb_build_object('state', 'ready');
end $$;

create function demo.s_set_password(p_id text, p_pw text, p_pw2 text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; v_id text := upper(btrim(coalesce(p_id, ''))); v_k text; tok uuid; v_pw text := btrim(coalesce(p_pw, ''));
begin
  v_k := 'p:' || left(v_id, 8);
  if demo._locked(v_k) or demo._locked('scan') then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into s from demo.students where id = v_id and active and kind = 'student' for update;
  if not found then perform demo._scan_fail(); return jsonb_build_object('ok', false, 'err', 'bad_login'); end if;
  if s.pw_hash is not null then return jsonb_build_object('ok', false, 'err', 'already_set'); end if;
  if v_pw !~ '^[0-9]{4,8}$' then return jsonb_build_object('ok', false, 'err', 'pw_format'); end if;
  if v_pw <> btrim(coalesce(p_pw2, '')) then return jsonb_build_object('ok', false, 'err', 'pw_mismatch'); end if;
  if demo._easy_pw(v_pw) then return jsonb_build_object('ok', false, 'err', 'pw_easy'); end if;
  update demo.students set pw_hash = extensions.crypt(v_pw, extensions.gen_salt('bf', 6)) where id = s.id;
  delete from demo.login_attempts where k = v_k;
  insert into demo.sessions(role, student_id, expires_at) values ('student', s.id, now() + interval '100 years') returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'id', s.id, 'name', s.full_name, 'group', s.group_name, 'kind', s.kind);
end $$;

create function demo.s_guest(p_name text, p_phone text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st demo.settings; g demo.students; v_ph text; v_nm text := demo._clean(p_name, 120); v_id text; tok uuid; v_k text;
begin
  v_ph := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9);
  v_k := 'g:' || v_ph;
  if demo._locked(v_k) or demo._locked('guest') then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into st from demo.settings where id = 1;
  if coalesce(btrim(st.guest_code), '') = '' then return jsonb_build_object('ok', false, 'err', 'guest_off'); end if;
  if length(v_nm) < 3 or length(v_nm) > 80 then return jsonb_build_object('ok', false, 'err', 'bad_name'); end if;
  if length(v_ph) <> 9 then return jsonb_build_object('ok', false, 'err', 'phone_format'); end if;
  if upper(btrim(coalesce(p_code, ''))) <> upper(btrim(st.guest_code)) then
    perform demo._fail(v_k, 5); perform demo._fail('guest', 60);
    return jsonb_build_object('ok', false, 'err', 'bad_code');
  end if;
  select * into g from demo.students where kind = 'guest' and phone = v_ph;
  if found then
    if g.guest_until < now() then return jsonb_build_object('ok', false, 'err', 'guest_expired'); end if;
  else
    loop
      v_id := 'G' || demo._digits(4);
      exit when not exists (select 1 from demo.students x where x.id = v_id);
    end loop;
    insert into demo.students(id, full_name, group_name, kind, phone, guest_until)
      values (v_id, v_nm, '', 'guest', v_ph, now() + interval '3 days') returning * into g;
  end if;
  delete from demo.login_attempts where k = v_k;
  delete from demo.sessions where expires_at < now();
  insert into demo.sessions(role, student_id, expires_at) values ('student', g.id, g.guest_until) returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'id', g.id, 'name', g.full_name, 'group', '', 'kind', 'guest', 'until', g.guest_until);
end $$;

-- ---------------------------------------------------------------- student app
create function demo.s_home(p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; td date := demo._today(); stk jsonb; v_xp int; v_rank int; v_gap int; v_of int; v_maps jsonb;
begin
  s := demo._student(p_token);
  insert into demo.visits(student_id, day) values (s.id, td)
  on conflict (student_id, day) do update set last_at = now(), n = demo.visits.n + 1;
  update demo.students set last_seen = now() where id = s.id;
  stk := demo._streak(s.id);
  perform demo._gifts(s.id, (stk->>'best')::int);
  v_xp := demo._xp(s.id);
  if s.kind = 'student' then
    with r as (select x.id, demo._xp(x.id) as xp from demo.students x where x.kind = 'student' and x.active and x.group_name = s.group_name)
    select 1 + count(*) filter (where r.xp > v_xp), min(r.xp) filter (where r.xp > v_xp) - v_xp, count(*)
      into v_rank, v_gap, v_of from r;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'note', m.note, 'area', m.area, 'banner', m.banner, 'xp', m.xp,
           'steps', (select jsonb_agg(jsonb_build_object('t', st.v->>'t', 'm', st.v->>'m', 'x', st.v->>'x', 'k', st.v->>'k') order by st.o)
                       from jsonb_array_elements(m.steps) with ordinality st(v, o)),
           'done', coalesce((select jsonb_agg(p.step order by p.step) from demo.progress p
                              where p.student_id = s.id and p.map_id = m.id and p.done_at is not null and p.step < jsonb_array_length(m.steps)), '[]'::jsonb),
           'draft', exists (select 1 from jsonb_array_elements(m.steps) st join demo.materials mt on mt.id = st->>'m' where mt.status = 'draft'),
           'cert', demo._certno(m.id, s.id))
         order by m.area, m.sort, m.created_at), '[]'::jsonb)
    into v_maps
    from demo.maps m where demo._visible(m.hidden, m.everyone, m.groups, s.kind, s.group_name);
  return jsonb_build_object(
    'me', jsonb_build_object('id', s.id, 'name', s.full_name, 'group', s.group_name, 'kind', s.kind, 'avatar', s.avatar, 'xp', v_xp,
                             'rank', v_rank, 'of', v_of, 'gap', v_gap, 'streak', stk, 'until', s.guest_until),
    'maps', v_maps,
    'gifts', coalesce((select jsonb_agg(g.streak order by g.streak) from demo.gifts g where g.student_id = s.id), '[]'::jsonb),
    'paper', (select count(*) from demo.results r join demo.tests t on t.id = r.test_id where r.student_id = s.id and t.released),
    'teacher', (select teacher_name from demo.settings where id = 1));
end $$;

-- "Bajardim" counts only with proof: a checked exercise or card test, a finished mock, or a lesson kept open for a minute
create function demo.s_mark(p_token uuid, p_map uuid, p_step int, p_done boolean, p_info text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; m demo.maps; v_n int; v_was boolean; v_done int; v_st jsonb; v_open timestamptz;
begin
  s := demo._student(p_token);
  select * into m from demo.maps where id = p_map;
  if not found or not demo._visible(m.hidden, m.everyone, m.groups, s.kind, s.group_name) then raise exception 'not_found'; end if;
  v_n := jsonb_array_length(m.steps);
  if p_step is null or p_step < 0 or p_step >= v_n then raise exception 'bad_input'; end if;
  if exists (select 1 from generate_series(0, p_step - 1) k
              where not exists (select 1 from demo.progress p where p.student_id = s.id and p.map_id = m.id and p.step = k and p.done_at is not null)) then
    raise exception 'locked_step';
  end if;
  select p.done_at is not null, p.opened_at into v_was, v_open from demo.progress p where p.student_id = s.id and p.map_id = m.id and p.step = p_step;
  v_was := coalesce(v_was, false);
  if p_done and not v_was then
    v_st := m.steps->p_step;
    if v_st->>'k' in ('exercise', 'cards', 'mock') then
      if not exists (select 1 from demo.attempts a where a.student_id = s.id and a.material = v_st->>'m' and a.section = v_st->>'x') then
        raise exception 'need_proof';
      end if;
    elsif v_open is null or v_open > now() - interval '50 seconds' then
      raise exception 'need_proof';
    end if;
  end if;
  insert into demo.progress(student_id, map_id, step, opened_at, done_at, info)
    values (s.id, m.id, p_step, now(), case when p_done then now() end, left(p_info, 60))
  on conflict (student_id, map_id, step) do update
    set opened_at = coalesce(demo.progress.opened_at, now()),
        done_at = case when p_done then coalesce(demo.progress.done_at, now()) else demo.progress.done_at end,
        info = case when p_done and p_info is not null and demo.progress.done_at is null then left(p_info, 60) else demo.progress.info end;
  select count(*) into v_done from demo.progress p where p.student_id = s.id and p.map_id = m.id and p.done_at is not null and p.step < v_n;
  return jsonb_build_object('gain', case when p_done and not v_was then m.xp else 0 end,
                            'xp', demo._xp(s.id), 'done', v_done, 'total', v_n, 'finished', v_done >= v_n,
                            'cert', demo._certno(m.id, s.id));
end $$;

create function demo.s_material(p_token uuid, p_material text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; mt demo.materials;
begin
  s := demo._student(p_token);
  select * into mt from demo.materials where id = p_material and role = 'study';
  if not found or not demo._can_open(s.kind, s.group_name, p_material) then raise exception 'not_found'; end if;
  return jsonb_build_object('id', mt.id, 'title', mt.title, 'area', mt.area, 'status', mt.status, 'content', demo._public_content(mt.content),
                            'who', jsonb_build_object('id', s.id, 'name', s.full_name));
end $$;

create function demo.s_attempt(p_token uuid, p_att jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; v_kind text := coalesce(p_att->>'kind', 'exercise');
begin
  s := demo._student(p_token);
  if v_kind not in ('exercise', 'cards') then raise exception 'bad_input'; end if;
  if not demo._can_open(s.kind, s.group_name, p_att->>'material') then raise exception 'not_found'; end if;
  if (p_att->>'total')::int is null or (p_att->>'total')::int <= 0 or (p_att->>'score')::int < 0 or (p_att->>'score')::int > (p_att->>'total')::int then
    raise exception 'bad_input';
  end if;
  insert into demo.attempts(id, student_id, material, section, map_id, step, kind, score, total, answers, secs)
    values ((p_att->>'id')::uuid, s.id, left(p_att->>'material', 40), left(p_att->>'section', 40), nullif(p_att->>'map', '')::uuid,
            (p_att->>'step')::int, v_kind, (p_att->>'score')::int, (p_att->>'total')::int,
            case when jsonb_typeof(p_att->'answers') = 'array' then p_att->'answers' else '[]'::jsonb end,
            least((p_att->>'secs')::int, 86400))
  on conflict (id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- mock exams are scored here: the browser never sees the answers before the paper is handed in
create function demo.s_mock_submit(p_token uuid, p_id uuid, p_material text, p_section text, p_answers jsonb, p_secs int, p_map uuid, p_step int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; mt demo.materials; v_sec jsonb; q jsonb; i int := 0; v_given text; v_right text; v_ok boolean;
        v_score int := 0; v_total int := 0; v_rev jsonb := '[]'::jsonb; v_parts jsonb := '[]'::jsonb; pt jsonb; v_a jsonb := '[]'::jsonb;
        v_areas jsonb := '{}'::jsonb; v_ar text; prev demo.attempts; v_ans jsonb := p_answers;
begin
  s := demo._student(p_token);
  select * into prev from demo.attempts where id = p_id;
  if prev.id is not null and prev.student_id <> s.id then raise exception 'bad_input'; end if;
  select * into mt from demo.materials where id = p_material and role = 'study';
  if not found or not demo._can_open(s.kind, s.group_name, p_material) then raise exception 'not_found'; end if;
  select x into v_sec from jsonb_array_elements(mt.content->'sections') x where x->>'id' = p_section and x->>'kind' = 'mock';
  if v_sec is null then raise exception 'not_found'; end if;
  if prev.id is not null then
    select coalesce(jsonb_agg(e->1 order by (e->>0)::int), '[]'::jsonb) into v_ans from jsonb_array_elements(prev.answers) e;
  end if;
  if jsonb_typeof(v_ans) is distinct from 'array' then raise exception 'bad_input'; end if;
  for q in select x.v from jsonb_array_elements(v_sec->'questions') with ordinality x(v, o) order by x.o loop
    i := i + 1; v_total := v_total + 1;
    v_given := left(coalesce(v_ans->>(i - 1), ''), 200);
    if q ? 'accept' then
      v_right := q->'accept'->>0;
      v_ok := demo._norm(v_given) <> '' and exists (select 1 from jsonb_array_elements_text(q->'accept') acc where demo._norm(acc) = demo._norm(v_given));
    else
      v_right := q->>'answer';
      v_ok := upper(btrim(v_given)) = upper(q->>'answer');
    end if;
    if v_ok then v_score := v_score + 1; end if;
    v_ar := coalesce(q->>'area', '0');
    v_areas := jsonb_set(v_areas, array[v_ar], jsonb_build_object(
      'score', coalesce((v_areas->v_ar->>'score')::int, 0) + case when v_ok then 1 else 0 end,
      'total', coalesce((v_areas->v_ar->>'total')::int, 0) + 1));
    v_a := v_a || jsonb_build_array(jsonb_build_array(i, v_given, v_ok, v_right));
    v_rev := v_rev || jsonb_build_object('n', i, 'given', v_given, 'ok', v_ok, 'right', v_right, 'why', q->>'why', 'src', q->>'src', 'ref', q->>'ref');
  end loop;
  for pt in select * from jsonb_array_elements(coalesce(v_sec->'parts', '[]'::jsonb)) loop
    v_parts := v_parts || jsonb_build_object('title', pt->>'title', 'total', (pt->>'to')::int - (pt->>'from')::int + 1,
      'score', (select count(*) from jsonb_array_elements(v_a) e where (e->>0)::int between (pt->>'from')::int and (pt->>'to')::int and (e->>2)::boolean));
  end loop;
  if prev.id is null then
    insert into demo.attempts(id, student_id, material, section, map_id, step, kind, score, total, answers, secs)
      values (p_id, s.id, p_material, p_section, p_map, p_step, 'mock', v_score, v_total, v_a, least(p_secs, 86400));
  end if;
  return jsonb_build_object('score', v_score, 'total', v_total, 'parts', v_parts, 'areas', v_areas, 'review', v_rev,
                            'secs', coalesce(prev.secs, p_secs), 'at', coalesce(prev.created_at, now()));
end $$;

create function demo.s_ranking(p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students;
begin
  s := demo._student(p_token);
  if s.kind = 'guest' then return jsonb_build_object('group', null, 'rows', '[]'::jsonb); end if;
  return jsonb_build_object('group', s.group_name, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('name', demo._short(r.full_name), 'xp', r.xp, 'avatar', r.avatar, 'me', r.id = s.id, 'rank', r.rk)
             order by r.rk, r.full_name)
      from (select y.*, rank() over (order by y.xp desc) as rk
              from (select x.id, x.full_name, x.avatar, demo._xp(x.id) as xp
                      from demo.students x where x.kind = 'student' and x.active and x.group_name = s.group_name) y) r), '[]'::jsonb));
end $$;

create function demo.s_profile(p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students;
begin
  s := demo._student(p_token);
  return jsonb_build_object(
    'me', jsonb_build_object('id', s.id, 'name', s.full_name, 'group', s.group_name, 'kind', s.kind, 'avatar', s.avatar,
                             'xp', demo._xp(s.id), 'streak', demo._streak(s.id), 'since', s.created_at),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('streak', g.streak, 'xp', g.xp, 'at', g.created_at) order by g.streak)
                         from demo.gifts g where g.student_id = s.id), '[]'::jsonb),
    'attempts', coalesce((select jsonb_agg(jsonb_build_object('kind', a.kind, 'material', a.material, 'section', a.section, 'score', a.score,
                             'total', a.total, 'at', a.created_at, 'area', mt.area, 'title', coalesce(sx.v->>'title', mt.title), 'mtitle', mt.title)
                           order by a.created_at desc)
                          from (select * from demo.attempts where student_id = s.id order by created_at desc limit 80) a
                          left join demo.materials mt on mt.id = a.material
                          left join lateral (select v from jsonb_array_elements(mt.content->'sections') v where v->>'id' = a.section limit 1) sx on true), '[]'::jsonb),
    'xplog', coalesce((select jsonb_agg(jsonb_build_object('at', e.at, 'xp', e.xp) order by e.at)
                        from (select p.done_at as at, m.xp from demo.progress p join demo.maps m on m.id = p.map_id
                               where p.student_id = s.id and p.done_at is not null and p.step < jsonb_array_length(m.steps)
                              union all select g.created_at, g.xp from demo.gifts g where g.student_id = s.id) e), '[]'::jsonb),
    'days', coalesce((select jsonb_agg(v.day order by v.day) from demo.visits v where v.student_id = s.id and v.day > demo._today() - 84), '[]'::jsonb),
    'paper', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'date', t.test_date, 'total', r.total) order by t.test_date)
                         from demo.results r join demo.tests t on t.id = r.test_id where r.student_id = s.id and t.released), '[]'::jsonb));
end $$;

create function demo.s_set_avatar(p_token uuid, p_avatar text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; v_t int[] := array[3, 7, 14, 30, 60];
begin
  s := demo._student(p_token);
  if coalesce(p_avatar, '') ~ '^a([1-9]|1[0-2])$' then null;
  elsif coalesce(p_avatar, '') ~ '^g[1-5]$' then
    if not exists (select 1 from demo.gifts g where g.student_id = s.id and g.streak = v_t[substr(p_avatar, 2)::int]) then raise exception 'locked_avatar'; end if;
  else raise exception 'bad_input';
  end if;
  update demo.students set avatar = p_avatar where id = s.id;
  return jsonb_build_object('avatar', p_avatar);
end $$;

-- ---------------------------------------------------------------- public landing
create function demo.app_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  with pub as (select mt.* from demo.materials mt
                where mt.role = 'study' and exists (select 1 from demo.maps m where not m.hidden and m.steps @> jsonb_build_array(jsonb_build_object('m', mt.id)))),
       sec as (select pub.id, x.v from pub, jsonb_array_elements(pub.content->'sections') x(v))
  select jsonb_build_object('brand', s.brand, 'teacher', s.teacher_name, 'ready', s.teacher_hash is not null, 'setup', s.setup_hash is not null,
    'phone', s.contact_phone, 'tg', s.contact_tg, 'addr', s.contact_addr, 'about', s.about, 'photo', s.photo is not null,
    'guests', coalesce(btrim(s.guest_code), '') <> '',
    'quiz', exists (select 1 from demo.materials q where q.role = 'landing'),
    'counts', jsonb_build_object(
       'topics', (select count(*) from pub where pub.area > 0),
       'mocks', (select count(*) from sec where sec.v->>'kind' = 'mock'),
       'lessons', (select count(*) from sec where sec.v->>'kind' = 'lesson'),
       'questions', (select coalesce(sum(jsonb_array_length(sec.v->'questions')), 0) from sec where sec.v->>'kind' in ('exercise', 'mock')),
       'cards', (select coalesce(sum(jsonb_array_length(sec.v->'cards')), 0) from sec where sec.v->>'kind' = 'cards')),
    'materials', coalesce((select jsonb_agg(jsonb_build_object('title', pub.title, 'area', pub.area, 'note', pub.note, 'banner', pub.banner,
                     'kinds', (select jsonb_object_agg(k.kind, k.n) from (select sec.v->>'kind' as kind, count(*) as n from sec where sec.id = pub.id group by 1) k))
                   order by pub.area, pub.sort) from pub), '[]'::jsonb))
    from demo.settings s where s.id = 1
$$;

create function demo.landing_photo() returns text
language sql stable security definer set search_path = '' as $$ select photo from demo.settings where id = 1 $$;

create function demo.landing_quiz() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', q.title, 'status', q.status, 'questions', q.content->'sections'->0->'questions')
    from demo.materials q where q.role = 'landing' order by q.sort limit 1
$$;

-- ---------------------------------------------------------------- teacher: overview, students, detail
create function demo.t_overview(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare td date := demo._today();
begin
  perform demo._auth(p_token, 'teacher');
  return jsonb_build_object(
    'students', (select count(*) from demo.students where kind = 'student' and active),
    'no_pw', (select count(*) from demo.students where kind = 'student' and active and pw_hash is null),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('group', g.group_name, 'n', g.n) order by g.group_name)
                          from (select group_name, count(*) as n from demo.students where kind = 'student' and active group by group_name) g), '[]'::jsonb),
    'guests', (select count(*) from demo.students where kind = 'guest' and guest_until > now()),
    'today', (select count(*) from demo.visits v where v.day = td),
    'week', (select count(distinct v.student_id) from demo.visits v where v.day > td - 7),
    'maps', (select count(*) from demo.maps where not hidden),
    'drafts', (select count(*) from demo.materials where status = 'draft'),
    'steps', (select count(*) from demo.progress where done_at is not null),
    'attempts', (select count(*) from demo.attempts where created_at > now() - interval '7 days'));
end $$;

create function demo.t_students(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  return coalesce((select jsonb_agg(to_jsonb(z) order by z."group", z.name) from (
    select y.*, rank() over (partition by y."group" order by y.xp desc) as place from (
      select s.id, s.full_name as name, s.group_name as "group", s.active, s.phone, s.pw_hash is not null as pw, s.created_at as created,
             s.last_seen as seen, s.avatar, demo._xp(s.id) as xp,
             (select count(*) from demo.progress p where p.student_id = s.id and p.done_at is not null) as steps,
             (demo._streak(s.id)->>'cur')::int as streak,
             (select round(100.0 * sum(a.score) / nullif(sum(a.total), 0)) from demo.attempts a where a.student_id = s.id) as avg,
             (select count(*) from demo.results r where r.student_id = s.id) as n,
             (select count(*) from demo.attempts a where a.student_id = s.id) as tries
        from demo.students s where s.kind = 'student') y) z), '[]'::jsonb);
end $$;

create function demo.t_student(p_token uuid, p_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s demo.students;
begin
  perform demo._auth(p_token, 'teacher');
  select * into s from demo.students where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return jsonb_build_object(
    'me', jsonb_build_object('id', s.id, 'name', s.full_name, 'group', s.group_name, 'kind', s.kind, 'phone', s.phone, 'pw', s.pw_hash is not null,
                             'xp', demo._xp(s.id), 'streak', demo._streak(s.id), 'seen', s.last_seen, 'avatar', s.avatar, 'active', s.active,
                             'until', s.guest_until, 'created', s.created_at),
    'maps', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'total', jsonb_array_length(m.steps),
                         'done', (select count(*) from demo.progress p where p.student_id = s.id and p.map_id = m.id and p.done_at is not null and p.step < jsonb_array_length(m.steps)),
                         'steps', (select jsonb_agg(jsonb_build_object('t', st.v->>'t', 'opened', p.opened_at, 'done', p.done_at, 'info', p.info) order by st.o)
                                     from jsonb_array_elements(m.steps) with ordinality st(v, o)
                                     left join demo.progress p on p.student_id = s.id and p.map_id = m.id and p.step = st.o - 1))
                         order by m.area, m.sort, m.created_at)
                       from demo.maps m where demo._visible(m.hidden, m.everyone, m.groups, s.kind, s.group_name)), '[]'::jsonb),
    'attempts', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'material', a.material, 'section', a.section, 'score', a.score,
                             'total', a.total, 'answers', a.answers, 'secs', a.secs, 'at', a.created_at, 'title', coalesce(sx.v->>'title', mt.title), 'mtitle', mt.title)
                           order by a.created_at desc)
                          from (select * from demo.attempts where student_id = s.id order by created_at desc limit 100) a
                          left join demo.materials mt on mt.id = a.material
                          left join lateral (select v from jsonb_array_elements(mt.content->'sections') v where v->>'id' = a.section limit 1) sx on true), '[]'::jsonb),
    'visits', coalesce((select jsonb_agg(jsonb_build_object('day', v.day, 'first', v.first_at, 'last', v.last_at, 'n', v.n) order by v.day desc)
                          from demo.visits v where v.student_id = s.id and v.day > demo._today() - 84), '[]'::jsonb),
    'paper', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'date', t.test_date, 'total', r.total, 'mcq', r.mcq, 'open', r.open_ok) order by t.test_date)
                         from demo.results r join demo.tests t on t.id = r.test_id where r.student_id = s.id), '[]'::jsonb));
end $$;

create function demo.t_student_reset_password(p_token uuid, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  update demo.students set pw_hash = null where id = p_id and kind = 'student';
  if not found then raise exception 'not_found'; end if;
  delete from demo.sessions where student_id = p_id;
  delete from demo.login_attempts where k = 'p:' || p_id;
end $$;

-- rows {id?, name, group, phone?}: the teacher's own 5-digit IDs, or a new random one; students set their own password
create function demo.t_students_add(p_token uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_id text; res jsonb := '[]'::jsonb; v_nm text; v_gr text; v_ph text;
begin
  perform demo._auth(p_token, 'teacher');
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'bad_input'; end if;
  if jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 100 then raise exception 'bad_input'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_nm := demo._clean(r->>'name', 200); v_gr := demo._clean(r->>'group', 200);
    v_ph := nullif(right(regexp_replace(coalesce(r->>'phone', ''), '\D', '', 'g'), 9), '');
    if length(v_nm) < 2 or length(v_nm) > 80 or length(v_gr) > 40 then raise exception 'bad_name'; end if;
    if v_ph is not null and length(v_ph) <> 9 then v_ph := null; end if;
    v_id := btrim(coalesce(r->>'id', ''));
    if v_id <> '' then
      if v_id !~ '^[1-9][0-9]{4}$' then raise exception 'bad_id'; end if;
      if exists (select 1 from demo.students x where x.id = v_id) then raise exception 'id_taken'; end if;
    else
      v_id := demo._new_student_id();
    end if;
    insert into demo.students(id, full_name, group_name, phone, kind) values (v_id, v_nm, v_gr, v_ph, 'student');
    res := res || jsonb_build_object('id', v_id, 'name', v_nm, 'group', v_gr);
  end loop;
  return res;
end $$;

create function demo.t_student_phone(p_token uuid, p_id text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ph text := nullif(right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9), '');
begin
  perform demo._auth(p_token, 'teacher');
  if v_ph is not null and length(v_ph) <> 9 then raise exception 'phone_format'; end if;
  update demo.students set phone = v_ph where id = p_id and kind = 'student';
  if not found then raise exception 'not_found'; end if;
end $$;

-- ---------------------------------------------------------------- teacher: library + maps
create function demo.t_materials(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  return coalesce((select jsonb_agg(jsonb_build_object('id', mt.id, 'title', mt.title, 'area', mt.area, 'role', mt.role, 'note', mt.note,
           'banner', mt.banner, 'xp', mt.xp, 'status', mt.status, 'steps', mt.steps,
           'sections', (select jsonb_agg(jsonb_build_object('id', x.v->>'id', 'kind', x.v->>'kind', 'title', x.v->>'title',
                           'n', coalesce(jsonb_array_length(x.v->'questions'), jsonb_array_length(x.v->'cards'), jsonb_array_length(x.v->'blocks'), 0)) order by x.o)
                          from jsonb_array_elements(mt.content->'sections') with ordinality x(v, o)),
           'maps', (select count(*) from demo.maps m where m.steps @> jsonb_build_array(jsonb_build_object('m', mt.id))))
         order by mt.role desc, mt.area, mt.sort, mt.title) from demo.materials mt), '[]'::jsonb);
end $$;

create function demo.t_material(p_token uuid, p_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare mt demo.materials;
begin
  perform demo._auth(p_token, 'teacher');
  select * into mt from demo.materials where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return jsonb_build_object('id', mt.id, 'title', mt.title, 'area', mt.area, 'role', mt.role, 'content', mt.content, 'status', mt.status,
                            'steps', mt.steps, 'who', jsonb_build_object('id', 'USTOZ', 'name', 'Ustoz'));
end $$;

create function demo.t_material_status(p_token uuid, p_id text, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  if p_status is null or p_status not in ('draft', 'approved') then raise exception 'bad_input'; end if;
  update demo.materials set status = p_status where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

create function demo.t_maps(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'note', m.note, 'area', m.area, 'banner', m.banner, 'xp', m.xp,
           'steps', m.steps, 'groups', m.groups, 'everyone', m.everyone, 'hidden', m.hidden, 'material', m.material, 'created', m.created_at,
           'started', (select count(distinct p.student_id) from demo.progress p where p.map_id = m.id),
           'finished', (select count(*) from (select p.student_id from demo.progress p
                                                where p.map_id = m.id and p.done_at is not null and p.step < jsonb_array_length(m.steps)
                                                group by p.student_id having count(*) >= jsonb_array_length(m.steps)) f))
         order by m.area, m.sort, m.created_at) from demo.maps m), '[]'::jsonb);
end $$;

create function demo.t_map_save(p_token uuid, p_map jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_ttl text := demo._clean(p_map->>'title', 200); v_st jsonb; v_steps jsonb := '[]'::jsonb; v_gr text[]; v_kind text;
        v_xp int := coalesce((p_map->>'xp')::int, 10); v_area int := coalesce((p_map->>'area')::int, 0);
begin
  perform demo._auth(p_token, 'teacher');
  if length(v_ttl) < 2 or length(v_ttl) > 80 then raise exception 'bad_title'; end if;
  if v_xp < 1 or v_xp > 200 or v_area < 0 or v_area > 12 then raise exception 'bad_input'; end if;
  if jsonb_typeof(p_map->'steps') is distinct from 'array' then raise exception 'bad_steps'; end if;
  if jsonb_array_length(p_map->'steps') < 1 or jsonb_array_length(p_map->'steps') > 40 then raise exception 'bad_steps'; end if;
  for v_st in select x.v from jsonb_array_elements(p_map->'steps') with ordinality x(v, o) order by x.o loop
    select x->>'kind' into v_kind from demo.materials mt, jsonb_array_elements(mt.content->'sections') x
     where mt.id = v_st->>'m' and mt.role = 'study' and x->>'id' = v_st->>'x' limit 1;
    if v_kind is null then raise exception 'bad_steps'; end if;
    v_steps := v_steps || jsonb_build_object('t', left(coalesce(nullif(demo._clean(v_st->>'t', 120), ''), 'Qadam'), 80),
                                             'm', v_st->>'m', 'x', v_st->>'x', 'k', v_kind);
  end loop;
  select coalesce(array_agg(distinct demo._clean(g, 40)) filter (where demo._clean(g, 40) <> ''), '{}') into v_gr
    from jsonb_array_elements_text(coalesce(p_map->'groups', '[]'::jsonb)) g;
  v_id := nullif(p_map->>'id', '')::uuid;
  if v_id is null then
    insert into demo.maps(material, title, note, area, banner, steps, xp, groups, everyone)
      values ((select mt.id from demo.materials mt where mt.id = p_map->>'material'), v_ttl, left(coalesce(p_map->>'note', ''), 300), v_area,
              coalesce(nullif(p_map->>'banner', ''), 'emerald'), v_steps, v_xp, v_gr, coalesce((p_map->>'everyone')::boolean, false))
      returning id into v_id;
  else
    update demo.maps set title = v_ttl, note = left(coalesce(p_map->>'note', ''), 300), area = v_area,
           banner = coalesce(nullif(p_map->>'banner', ''), banner), steps = v_steps, xp = v_xp,
           groups = v_gr, everyone = coalesce((p_map->>'everyone')::boolean, everyone)
     where id = v_id;
    if not found then raise exception 'not_found'; end if;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create function demo.t_publish(p_token uuid, p_material text, p_groups jsonb, p_everyone boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare mt demo.materials;
begin
  perform demo._auth(p_token, 'teacher');
  select * into mt from demo.materials where id = p_material and role = 'study';
  if not found then raise exception 'not_found'; end if;
  return demo.t_map_save(p_token, jsonb_build_object('material', mt.id, 'title', mt.title, 'note', mt.note, 'area', mt.area, 'banner', mt.banner,
           'xp', mt.xp, 'steps', (select jsonb_agg(jsonb_build_object('t', x.v->>'t', 'm', mt.id, 'x', x.v->>'x') order by x.o)
                                   from jsonb_array_elements(mt.steps) with ordinality x(v, o)),
           'groups', coalesce(p_groups, '[]'::jsonb), 'everyone', coalesce(p_everyone, false)));
end $$;

create function demo.t_map_hide(p_token uuid, p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  update demo.maps set hidden = coalesce(p_hidden, true) where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

create function demo.t_map_delete(p_token uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  delete from demo.maps where id = p_id;
end $$;

create function demo.t_ranking(p_token uuid, p_group text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.full_name, 'xp', r.xp, 'avatar', r.avatar, 'rank', r.rk) order by r.rk, r.full_name)
    from (select y.*, rank() over (order by y.xp desc) as rk
            from (select x.id, x.full_name, x.avatar, demo._xp(x.id) as xp from demo.students x
                   where x.kind = 'student' and x.active and x.group_name = coalesce(p_group, '')) y) r), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- teacher: activity, guests, settings
create function demo.t_activity(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare td date := demo._today();
begin
  perform demo._auth(p_token, 'teacher');
  return jsonb_build_object(
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'n', (select count(*) from demo.visits v where v.day = d::date)) order by d)
               from generate_series(td - 13, td, interval '1 day') d),
    'today', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.full_name, 'group', s.group_name, 'kind', s.kind,
                          'first', v.first_at, 'last', v.last_at, 'n', v.n) order by v.last_at desc)
                         from demo.visits v join demo.students s on s.id = v.student_id where v.day = td), '[]'::jsonb),
    'away', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.full_name, 'group', s.group_name, 'phone', s.phone, 'seen', s.last_seen)
                          order by s.last_seen nulls first)
                        from demo.students s where s.kind = 'student' and s.active
                         and not exists (select 1 from demo.visits v where v.student_id = s.id and v.day > td - 7)), '[]'::jsonb),
    'feed', coalesce((select jsonb_agg(q.f order by q.f->>'at' desc) from (
        (select jsonb_build_object('type', a.kind, 'at', a.created_at, 'id', s.id, 'name', s.full_name, 'group', s.group_name,
                 'score', a.score, 'total', a.total, 'title', coalesce(sx.v->>'title', mt.title)) as f
           from demo.attempts a join demo.students s on s.id = a.student_id
           left join demo.materials mt on mt.id = a.material
           left join lateral (select v from jsonb_array_elements(mt.content->'sections') v where v->>'id' = a.section limit 1) sx on true
          order by a.created_at desc limit 40)
        union all
        (select jsonb_build_object('type', 'step', 'at', p.done_at, 'id', s.id, 'name', s.full_name, 'group', s.group_name,
                 'title', m.title || ': ' || coalesce(m.steps->p.step->>'t', '')) as f
           from demo.progress p join demo.students s on s.id = p.student_id join demo.maps m on m.id = p.map_id
          where p.done_at is not null order by p.done_at desc limit 40)) q), '[]'::jsonb));
end $$;

create function demo.t_guests(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.full_name, 'phone', s.phone, 'created', s.created_at, 'until', s.guest_until,
                       'seen', s.last_seen, 'steps', (select count(*) from demo.progress p where p.student_id = s.id and p.done_at is not null),
                       'tries', (select count(*) from demo.attempts a where a.student_id = s.id)) order by s.created_at desc)
                     from demo.students s where s.kind = 'guest'), '[]'::jsonb);
end $$;

create function demo.t_guests_purge(p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  perform demo._auth(p_token, 'teacher');
  delete from demo.students where kind = 'guest' and guest_until < now();
  get diagnostics v_n = row_count;
  return jsonb_build_object('deleted', v_n);
end $$;

create function demo.t_settings(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare st demo.settings;
begin
  perform demo._auth(p_token, 'teacher');
  select * into st from demo.settings where id = 1;
  return jsonb_build_object('brand', st.brand, 'teacher', st.teacher_name, 'show_rank', st.show_rank, 'guest_code', st.guest_code,
    'phone', st.contact_phone, 'tg', st.contact_tg, 'addr', st.contact_addr, 'about', st.about, 'photo', st.photo is not null);
end $$;

create function demo.t_settings_save(p_token uuid, p_set jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_b text := demo._clean(p_set->>'brand', 100); v_n text := demo._clean(p_set->>'teacher', 100);
        v_gc text := upper(demo._clean(p_set->>'guest_code', 40)); v_ph text := demo._clean(p_set->>'phone', 40);
        v_tg text := demo._clean(p_set->>'tg', 80); v_ad text := demo._clean(p_set->>'addr', 160); v_ab text := left(btrim(coalesce(p_set->>'about', '')), 600);
begin
  perform demo._auth(p_token, 'teacher');
  if length(v_b) < 1 or length(v_b) > 40 or length(v_n) > 60 then raise exception 'bad_input'; end if;
  if v_gc <> '' and v_gc !~ '^[A-Z0-9-]{4,20}$' then raise exception 'bad_code'; end if;
  if v_ph <> '' and v_ph !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'bad_phone'; end if;
  v_tg := regexp_replace(v_tg, '^(https?://)?(t\.me/|telegram\.me/)?@?', '');
  if v_tg <> '' and v_tg !~ '^[A-Za-z0-9_]{4,40}$' then raise exception 'bad_tg'; end if;
  update demo.settings set brand = v_b, teacher_name = v_n, show_rank = coalesce((p_set->>'show_rank')::boolean, show_rank),
         guest_code = nullif(v_gc, ''), contact_phone = nullif(v_ph, ''), contact_tg = nullif(v_tg, ''), contact_addr = nullif(v_ad, ''),
         about = nullif(v_ab, ''), updated_at = now() where id = 1;
  return demo.t_settings(p_token);
end $$;

create function demo.t_photo_save(p_token uuid, p_data text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  if p_data is not null and (p_data !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(p_data) > 700000) then raise exception 'bad_photo'; end if;
  update demo.settings set photo = p_data, updated_at = now() where id = 1;
end $$;

-- teacher sessions slide (90 days); guests stop at the end of their 3 days
create or replace function demo.whoami(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r record;
begin
  update demo.sessions s set expires_at = now() + interval '90 days'
   where s.token = p_token and s.role = 'teacher' and s.expires_at > now() and s.expires_at < now() + interval '89 days';
  select s.role, s.student_id, st.full_name, st.group_name, st.active, st.kind, st.guest_until into r
    from demo.sessions s left join demo.students st on st.id = s.student_id
   where s.token = p_token and s.expires_at > now();
  if not found then return null; end if;
  if r.role = 'teacher' then
    return jsonb_build_object('role', 'teacher', 'name', (select teacher_name from demo.settings where id = 1));
  end if;
  if not coalesce(r.active, false) or (r.kind = 'guest' and r.guest_until < now()) then return null; end if;
  return jsonb_build_object('role', 'student', 'id', r.student_id, 'name', r.full_name, 'group', r.group_name, 'kind', r.kind);
end $$;

-- ---------------------------------------------------------------- who may call what
revoke execute on all functions in schema demo from public, anon, authenticated;
grant execute on function
  demo.app_info(), demo.landing_photo(), demo.landing_quiz(),
  demo.teacher_setup(text, text, text, text), demo.teacher_signin(text),
  demo.s_check(text), demo.s_login(text, text), demo.s_set_password(text, text, text), demo.s_guest(text, text, text),
  demo.logout(uuid), demo.whoami(uuid),
  demo.s_home(uuid), demo.s_mark(uuid, uuid, int, boolean, text), demo.s_material(uuid, text), demo.s_attempt(uuid, jsonb),
  demo.s_mock_submit(uuid, uuid, text, text, jsonb, int, uuid, int), demo.s_ranking(uuid), demo.s_profile(uuid),
  demo.s_set_avatar(uuid, text), demo.s_results(uuid),
  demo.t_overview(uuid), demo.t_students(uuid), demo.t_student(uuid, text), demo.t_students_add(uuid, jsonb),
  demo.t_student_update(uuid, text, text, text, boolean), demo.t_student_reset_password(uuid, text),
  demo.t_student_phone(uuid, text, text), demo.t_student_delete(uuid, text),
  demo.t_materials(uuid), demo.t_material(uuid, text), demo.t_material_status(uuid, text, text),
  demo.t_maps(uuid), demo.t_map_save(uuid, jsonb), demo.t_publish(uuid, text, jsonb, boolean),
  demo.t_map_hide(uuid, uuid, boolean), demo.t_map_delete(uuid, uuid), demo.t_ranking(uuid, text),
  demo.t_activity(uuid), demo.t_guests(uuid), demo.t_guests_purge(uuid),
  demo.t_settings(uuid), demo.t_settings_save(uuid, jsonb), demo.t_photo_save(uuid, text), demo.t_password(uuid, text, text),
  demo.t_tests(uuid), demo.t_test_save(uuid, uuid, text, date, text, jsonb, text), demo.t_test_delete(uuid, uuid),
  demo.t_release(uuid, uuid, boolean, boolean),
  demo.t_result_save(uuid, uuid, text, text, text), demo.t_results(uuid, uuid), demo.t_result_delete(uuid, uuid, text)
to anon, authenticated;
