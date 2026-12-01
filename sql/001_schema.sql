-- Demo platform (any subject) · schema + API, in its own "demo" schema
-- All tables have RLS on and no policies: the browser can never read them directly.
-- Everything goes through SECURITY DEFINER functions that check a session token first.

create table demo.settings (
  id int primary key default 1 check (id = 1),
  brand text not null default 'DEMO AKADEMIYA' check (length(brand) between 1 and 40),
  teacher_name text not null default '' check (length(teacher_name) <= 60),
  teacher_login text,
  teacher_hash text,
  setup_hash text,
  show_rank boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into demo.settings(id) values (1);

create table demo.students (
  id text primary key check (id ~ '^[1-9][0-9]{4}$'),
  full_name text not null check (length(btrim(full_name)) between 2 and 80),
  group_name text not null default '' check (length(group_name) <= 40),
  pin_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table demo.tests (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 2 and 80),
  test_date date not null default current_date,
  answer_key text not null check (answer_key ~ '^[ABCD]{35}$'),
  open_answers jsonb not null default '[]'::jsonb check (jsonb_typeof(open_answers) = 'array'),
  areas text not null check (areas ~ '^[123]{45}$'),
  released boolean not null default false,
  released_at timestamptz,
  show_key boolean not null default true,
  created_at timestamptz not null default now()
);

create table demo.results (
  test_id uuid not null references demo.tests(id) on delete cascade,
  student_id text not null references demo.students(id) on delete cascade,
  answers text not null check (answers ~ '^[ABCD*-]{35}$'),      -- '-' empty, '*' several marks
  open_marks text not null check (open_marks ~ '^[01]{10}$'),
  mcq int not null, open_ok int not null, total int not null,
  a1 int not null, a2 int not null, a3 int not null,
  scanned_at timestamptz not null default now(),
  primary key (test_id, student_id)
);
create index results_student_idx on demo.results(student_id);

create table demo.sessions (
  token uuid primary key default gen_random_uuid(),
  role text not null check (role in ('teacher','student')),
  student_id text references demo.students(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_exp_idx on demo.sessions(expires_at);
create index sessions_student_idx on demo.sessions(student_id);

create table demo.login_attempts (
  k text primary key,
  fails int not null default 0,
  locked_until timestamptz
);

alter table demo.settings enable row level security;
alter table demo.students enable row level security;
alter table demo.tests enable row level security;
alter table demo.results enable row level security;
alter table demo.sessions enable row level security;
alter table demo.login_attempts enable row level security;
revoke all on demo.settings, demo.students, demo.tests, demo.results, demo.sessions, demo.login_attempts from anon, authenticated;

-- ---------------------------------------------------------------- helpers (not callable from the browser)
create function demo._auth(p_token uuid, p_role text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare r record;
begin
  select s.role, s.student_id into r from demo.sessions s where s.token = p_token and s.expires_at > now();
  if not found or r.role is distinct from p_role then raise exception 'auth'; end if;
  if p_role = 'student' then
    if not exists (select 1 from demo.students st where st.id = r.student_id and st.active) then raise exception 'auth'; end if;
    return r.student_id;
  end if;
  return 'teacher';
end $$;

create function demo._score(p_key text, p_areas text, p_answers text, p_open text,
  out mcq int, out open_ok int, out total int, out a1 int, out a2 int, out a3 int)
language plpgsql immutable set search_path = '' as $$
declare i int; ar text;
begin
  mcq := 0; open_ok := 0; a1 := 0; a2 := 0; a3 := 0;
  for i in 1..35 loop
    if substr(p_answers, i, 1) = substr(p_key, i, 1) then
      mcq := mcq + 1; ar := substr(p_areas, i, 1);
      if ar = '1' then a1 := a1 + 1; elsif ar = '2' then a2 := a2 + 1; else a3 := a3 + 1; end if;
    end if;
  end loop;
  for i in 1..10 loop
    if substr(p_open, i, 1) = '1' then
      open_ok := open_ok + 1; ar := substr(p_areas, 35 + i, 1);
      if ar = '1' then a1 := a1 + 1; elsif ar = '2' then a2 := a2 + 1; else a3 := a3 + 1; end if;
    end if;
  end loop;
  total := mcq + open_ok;
end $$;

create function demo._locked(p_k text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from demo.login_attempts a where a.k = p_k and a.locked_until > now())
$$;

create function demo._failed(p_k text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into demo.login_attempts(k, fails) values (p_k, 1)
  on conflict (k) do update set fails = demo.login_attempts.fails + 1;
  update demo.login_attempts set locked_until = now() + interval '15 minutes', fails = 0
   where k = p_k and fails >= 10;
end $$;

-- n random decimal digits (rejection sampling, no modulo bias)
create function demo._digits(n int) returns text
language plpgsql volatile set search_path = '' as $$
declare s text := ''; b int;
begin
  while length(s) < n loop
    b := get_byte(extensions.gen_random_bytes(1), 0);
    if b < 250 then s := s || (b % 10)::text; end if;
  end loop;
  return s;
end $$;

create function demo._new_student_id() returns text
language plpgsql volatile set search_path = '' as $$
declare c text; tries int := 0;
begin
  loop
    c := demo._digits(5);
    if substr(c, 1, 1) <> '0' and not exists (select 1 from demo.students s where s.id = c) then return c; end if;
    tries := tries + 1;
    if tries > 500 then raise exception 'id_space'; end if;
  end loop;
end $$;

create function demo._clean(p text, maxlen int) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), maxlen)
$$;

-- ---------------------------------------------------------------- public / login
create function demo.app_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('brand', s.brand, 'teacher', s.teacher_name,
                            'ready', s.teacher_hash is not null, 'setup', s.setup_hash is not null)
    from demo.settings s where s.id = 1
$$;

create function demo.teacher_setup(p_code text, p_login text, p_password text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st demo.settings; tok uuid; nm text := demo._clean(p_name, 60); lg text := lower(btrim(coalesce(p_login, '')));
begin
  if demo._locked('setup') then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into st from demo.settings where id = 1 for update;
  if st.setup_hash is null then return jsonb_build_object('ok', false, 'err', 'claimed'); end if;
  if extensions.crypt(coalesce(btrim(p_code), ''), st.setup_hash) <> st.setup_hash then
    perform demo._failed('setup');
    return jsonb_build_object('ok', false, 'err', 'bad_code');
  end if;
  if lg !~ '^[a-z0-9_.]{3,30}$' then return jsonb_build_object('ok', false, 'err', 'login_format'); end if;
  if p_password is null or length(p_password) < 6 or length(p_password) > 72 then
    return jsonb_build_object('ok', false, 'err', 'weak_password');
  end if;
  if nm = '' then nm := 'O‘qituvchi'; end if;
  update demo.settings set teacher_login = lg, teacher_hash = extensions.crypt(p_password, extensions.gen_salt('bf', 8)),
         teacher_name = nm, setup_hash = null, updated_at = now() where id = 1;
  delete from demo.sessions where role = 'teacher';
  delete from demo.login_attempts where k = 'setup';
  insert into demo.sessions(role, expires_at) values ('teacher', now() + interval '30 days') returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'name', nm);
end $$;

create function demo.teacher_login(p_login text, p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st demo.settings; tok uuid;
begin
  if demo._locked('teacher') then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into st from demo.settings where id = 1;
  if st.teacher_hash is null then return jsonb_build_object('ok', false, 'err', 'not_ready'); end if;
  if lower(btrim(coalesce(p_login, ''))) <> st.teacher_login
     or extensions.crypt(coalesce(p_password, ''), st.teacher_hash) <> st.teacher_hash then
    perform demo._failed('teacher');
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  delete from demo.login_attempts where k = 'teacher';
  delete from demo.sessions where expires_at < now();
  insert into demo.sessions(role, expires_at) values ('teacher', now() + interval '30 days') returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'name', st.teacher_name);
end $$;

create function demo.student_login(p_id text, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; tok uuid; v_id text := btrim(coalesce(p_id, '')); v_k text;
begin
  v_k := 's:' || left(v_id, 8);
  if demo._locked(v_k) then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into s from demo.students where id = v_id and active;
  if not found then
    perform extensions.crypt('0000', extensions.gen_salt('bf', 5));            -- same work either way
    if v_id ~ '^[0-9]{5}$' then perform demo._failed(v_k); end if;
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  if extensions.crypt(btrim(coalesce(p_pin, '')), s.pin_hash) <> s.pin_hash then
    perform demo._failed(v_k);
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  delete from demo.login_attempts where k = v_k;
  delete from demo.sessions where expires_at < now();
  insert into demo.sessions(role, student_id, expires_at) values ('student', s.id, now() + interval '30 days') returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'id', s.id, 'name', s.full_name, 'group', s.group_name);
end $$;

create function demo.logout(p_token uuid) returns void
language sql security definer set search_path = '' as $$
  delete from demo.sessions where token = p_token
$$;

create function demo.whoami(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r record;
begin
  select s.role, s.student_id, st.full_name, st.group_name, st.active into r
    from demo.sessions s left join demo.students st on st.id = s.student_id
   where s.token = p_token and s.expires_at > now();
  if not found then return null; end if;
  if r.role = 'teacher' then
    return jsonb_build_object('role', 'teacher', 'name', (select teacher_name from demo.settings where id = 1));
  end if;
  if not coalesce(r.active, false) then return null; end if;
  return jsonb_build_object('role', 'student', 'id', r.student_id, 'name', r.full_name, 'group', r.group_name);
end $$;

-- ---------------------------------------------------------------- teacher: students
create function demo.t_students(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.full_name, 'group', s.group_name,
            'active', s.active, 'created', s.created_at,
            'n', (select count(*) from demo.results r where r.student_id = s.id))
          order by s.group_name, s.full_name) from demo.students s), '[]'::jsonb);
end $$;

create function demo.t_students_add(p_token uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; nid text; pin text; res jsonb := '[]'::jsonb; nm text; gr text;
begin
  perform demo._auth(p_token, 'teacher');
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'bad_input'; end if;
  if jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 60 then raise exception 'bad_input'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    nm := demo._clean(r->>'name', 200); gr := demo._clean(r->>'group', 200);
    if length(nm) < 2 or length(nm) > 80 or length(gr) > 40 then raise exception 'bad_name'; end if;
    nid := demo._new_student_id(); pin := demo._digits(4);
    insert into demo.students(id, full_name, group_name, pin_hash)
      values (nid, nm, gr, extensions.crypt(pin, extensions.gen_salt('bf', 5)));
    res := res || jsonb_build_object('id', nid, 'name', nm, 'group', gr, 'pin', pin);
  end loop;
  return res;
end $$;

create function demo.t_student_update(p_token uuid, p_id text, p_name text, p_group text, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare nm text := demo._clean(p_name, 200); gr text := demo._clean(p_group, 200);
begin
  perform demo._auth(p_token, 'teacher');
  if length(nm) < 2 or length(nm) > 80 or length(gr) > 40 then raise exception 'bad_name'; end if;
  update demo.students set full_name = nm, group_name = gr, active = coalesce(p_active, active) where id = p_id;
  if not found then raise exception 'not_found'; end if;
  if p_active is false then delete from demo.sessions where student_id = p_id; end if;
end $$;

create function demo.t_student_reset_pin(p_token uuid, p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pin text := demo._digits(4);
begin
  perform demo._auth(p_token, 'teacher');
  update demo.students set pin_hash = extensions.crypt(pin, extensions.gen_salt('bf', 5)) where id = p_id;
  if not found then raise exception 'not_found'; end if;
  delete from demo.sessions where student_id = p_id;
  delete from demo.login_attempts where k = 's:' || p_id;
  return jsonb_build_object('id', p_id, 'pin', pin);
end $$;

create function demo.t_student_delete(p_token uuid, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  delete from demo.students where id = p_id;
end $$;

-- ---------------------------------------------------------------- teacher: tests
create function demo.t_tests(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'date', t.test_date,
            'key', t.answer_key, 'open', t.open_answers, 'areas', t.areas,
            'released', t.released, 'released_at', t.released_at, 'show_key', t.show_key,
            'n', (select count(*) from demo.results r where r.test_id = t.id),
            'avg', (select round(avg(r.total)::numeric, 1) from demo.results r where r.test_id = t.id))
          order by t.test_date desc, t.created_at desc) from demo.tests t), '[]'::jsonb);
end $$;

create function demo.t_test_save(p_token uuid, p_id uuid, p_title text, p_date date, p_key text, p_open jsonb, p_areas text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare tid uuid; ttl text := demo._clean(p_title, 200); op jsonb;
begin
  perform demo._auth(p_token, 'teacher');
  if length(ttl) < 2 or length(ttl) > 80 then raise exception 'bad_title'; end if;
  if coalesce(p_key, '') !~ '^[ABCD]{35}$' then raise exception 'bad_key'; end if;
  if coalesce(p_areas, '') !~ '^[123]{45}$' then raise exception 'bad_areas'; end if;
  if jsonb_typeof(coalesce(p_open, '[]'::jsonb)) <> 'array' then raise exception 'bad_open'; end if;
  if jsonb_array_length(coalesce(p_open, '[]'::jsonb)) > 10 then raise exception 'bad_open'; end if;
  select coalesce(jsonb_agg(left(coalesce(e #>> '{}', ''), 120)), '[]'::jsonb) into op from jsonb_array_elements(coalesce(p_open, '[]'::jsonb)) e;
  if p_id is null then
    insert into demo.tests(title, test_date, answer_key, open_answers, areas)
      values (ttl, coalesce(p_date, current_date), p_key, op, p_areas) returning id into tid;
  else
    update demo.tests set title = ttl, test_date = coalesce(p_date, test_date), answer_key = p_key, open_answers = op, areas = p_areas
     where id = p_id returning id into tid;
    if tid is null then raise exception 'not_found'; end if;
    update demo.results r set (mcq, open_ok, total, a1, a2, a3) =
      (select sc.mcq, sc.open_ok, sc.total, sc.a1, sc.a2, sc.a3 from demo._score(p_key, p_areas, r.answers, r.open_marks) sc)
     where r.test_id = tid;
  end if;
  return jsonb_build_object('id', tid);
end $$;

create function demo.t_test_delete(p_token uuid, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  delete from demo.tests where id = p_id;
end $$;

create function demo.t_release(p_token uuid, p_id uuid, p_on boolean, p_show_key boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t demo.tests;
begin
  perform demo._auth(p_token, 'teacher');
  update demo.tests set released = coalesce(p_on, released),
         released_at = case when coalesce(p_on, released) then coalesce(released_at, now()) else null end,
         show_key = coalesce(p_show_key, show_key)
   where id = p_id returning * into t;
  if t.id is null then raise exception 'not_found'; end if;
  return jsonb_build_object('released', t.released, 'show_key', t.show_key, 'released_at', t.released_at);
end $$;

-- ---------------------------------------------------------------- teacher: results
create function demo.t_result_save(p_token uuid, p_test uuid, p_student text, p_answers text, p_open text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t demo.tests; sc record; existed boolean;
begin
  perform demo._auth(p_token, 'teacher');
  if coalesce(p_answers, '') !~ '^[ABCD*-]{35}$' or coalesce(p_open, '') !~ '^[01]{10}$' then raise exception 'bad_input'; end if;
  select * into t from demo.tests where id = p_test;
  if not found then raise exception 'not_found'; end if;
  if not exists (select 1 from demo.students s where s.id = p_student) then raise exception 'no_student'; end if;
  existed := exists (select 1 from demo.results r where r.test_id = p_test and r.student_id = p_student);
  select * into sc from demo._score(t.answer_key, t.areas, p_answers, p_open);
  insert into demo.results(test_id, student_id, answers, open_marks, mcq, open_ok, total, a1, a2, a3)
    values (p_test, p_student, p_answers, p_open, sc.mcq, sc.open_ok, sc.total, sc.a1, sc.a2, sc.a3)
  on conflict (test_id, student_id) do update set answers = excluded.answers, open_marks = excluded.open_marks,
    mcq = excluded.mcq, open_ok = excluded.open_ok, total = excluded.total,
    a1 = excluded.a1, a2 = excluded.a2, a3 = excluded.a3, scanned_at = now();
  return jsonb_build_object('mcq', sc.mcq, 'open_ok', sc.open_ok, 'total', sc.total,
                            'a1', sc.a1, 'a2', sc.a2, 'a3', sc.a3, 'replaced', existed);
end $$;

create function demo.t_results(p_token uuid, p_test uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.student_id, 'name', s.full_name, 'group', s.group_name,
            'answers', r.answers, 'open', r.open_marks, 'mcq', r.mcq, 'open_ok', r.open_ok, 'total', r.total,
            'a1', r.a1, 'a2', r.a2, 'a3', r.a3, 'at', r.scanned_at)
          order by r.total desc, r.mcq desc, s.full_name)
     from demo.results r join demo.students s on s.id = r.student_id where r.test_id = p_test), '[]'::jsonb);
end $$;

create function demo.t_result_delete(p_token uuid, p_test uuid, p_student text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  delete from demo.results where test_id = p_test and student_id = p_student;
end $$;

-- ---------------------------------------------------------------- teacher: settings
create function demo.t_settings_save(p_token uuid, p_brand text, p_name text, p_show_rank boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st demo.settings; b text := demo._clean(p_brand, 100); n text := demo._clean(p_name, 100);
begin
  perform demo._auth(p_token, 'teacher');
  if length(b) < 1 or length(b) > 40 or length(n) > 60 then raise exception 'bad_input'; end if;
  update demo.settings set brand = b, teacher_name = n, show_rank = coalesce(p_show_rank, show_rank), updated_at = now()
   where id = 1 returning * into st;
  return jsonb_build_object('brand', st.brand, 'teacher', st.teacher_name, 'show_rank', st.show_rank);
end $$;

create function demo.t_settings(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare st demo.settings;
begin
  perform demo._auth(p_token, 'teacher');
  select * into st from demo.settings where id = 1;
  return jsonb_build_object('brand', st.brand, 'teacher', st.teacher_name, 'login', st.teacher_login, 'show_rank', st.show_rank);
end $$;

create function demo.t_password(p_token uuid, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st demo.settings;
begin
  perform demo._auth(p_token, 'teacher');
  select * into st from demo.settings where id = 1 for update;
  if extensions.crypt(coalesce(p_old, ''), st.teacher_hash) <> st.teacher_hash then
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  if p_new is null or length(p_new) < 6 or length(p_new) > 72 then return jsonb_build_object('ok', false, 'err', 'weak_password'); end if;
  update demo.settings set teacher_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 8)), updated_at = now() where id = 1;
  delete from demo.sessions where role = 'teacher' and token <> p_token;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- student
create function demo.s_results(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare sid text; showr boolean;
begin
  sid := demo._auth(p_token, 'student');
  select show_rank into showr from demo.settings where id = 1;
  return coalesce((select jsonb_agg(x order by x->>'date' desc, x->>'title') from (
    select jsonb_build_object('test', t.id, 'title', t.title, 'date', t.test_date,
      'total', r.total, 'mcq', r.mcq, 'open_ok', r.open_ok, 'a1', r.a1, 'a2', r.a2, 'a3', r.a3,
      'answers', r.answers, 'open', r.open_marks, 'areas', t.areas,
      'key', case when t.show_key then t.answer_key end,
      'open_answers', case when t.show_key then t.open_answers end,
      'rank', case when showr then 1 + (select count(*) from demo.results r2 where r2.test_id = t.id and r2.total > r.total) end,
      'of', (select count(*) from demo.results r2 where r2.test_id = t.id),
      'avg', (select round(avg(r2.total)::numeric, 1) from demo.results r2 where r2.test_id = t.id),
      'best', (select max(r2.total) from demo.results r2 where r2.test_id = t.id)) as x
      from demo.results r join demo.tests t on t.id = r.test_id
     where r.student_id = sid and t.released) q), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- who may call what
revoke execute on all functions in schema demo from public, anon, authenticated;
grant execute on function
  demo.app_info(), demo.teacher_setup(text, text, text, text), demo.teacher_login(text, text),
  demo.student_login(text, text), demo.logout(uuid), demo.whoami(uuid),
  demo.t_students(uuid), demo.t_students_add(uuid, jsonb), demo.t_student_update(uuid, text, text, text, boolean),
  demo.t_student_reset_pin(uuid, text), demo.t_student_delete(uuid, text),
  demo.t_tests(uuid), demo.t_test_save(uuid, uuid, text, date, text, jsonb, text), demo.t_test_delete(uuid, uuid),
  demo.t_release(uuid, uuid, boolean, boolean),
  demo.t_result_save(uuid, uuid, text, text, text), demo.t_results(uuid, uuid), demo.t_result_delete(uuid, uuid, text),
  demo.t_settings(uuid), demo.t_settings_save(uuid, text, text, boolean), demo.t_password(uuid, text, text),
  demo.s_results(uuid)
to anon, authenticated;
