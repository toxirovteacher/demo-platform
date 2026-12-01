-- Demo platform · simpler teacher login: one password, no username.
-- Sessions last 90 days and are renewed every time the app is opened (whoami).

drop function if exists demo.teacher_login(text, text);

create or replace function demo.teacher_signin(p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st demo.settings; tok uuid;
begin
  if demo._locked('teacher') then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into st from demo.settings where id = 1;
  if st.teacher_hash is null then return jsonb_build_object('ok', false, 'err', 'not_ready'); end if;
  if extensions.crypt(coalesce(p_password, ''), st.teacher_hash) <> st.teacher_hash then
    perform demo._failed('teacher');
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  delete from demo.login_attempts where k = 'teacher';
  delete from demo.sessions where expires_at < now();
  insert into demo.sessions(role, expires_at) values ('teacher', now() + interval '90 days') returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'name', st.teacher_name);
end $$;

-- setup: one-time code + password; name optional (can be changed later in Settings)
create or replace function demo.teacher_setup(p_code text, p_login text, p_password text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare st demo.settings; tok uuid; nm text := demo._clean(p_name, 60);
begin
  if demo._locked('setup') then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into st from demo.settings where id = 1 for update;
  if st.setup_hash is null then return jsonb_build_object('ok', false, 'err', 'claimed'); end if;
  if extensions.crypt(upper(btrim(coalesce(p_code, ''))), st.setup_hash) <> st.setup_hash then
    perform demo._failed('setup');
    return jsonb_build_object('ok', false, 'err', 'bad_code');
  end if;
  if p_password is null or length(p_password) < 6 or length(p_password) > 72 then
    return jsonb_build_object('ok', false, 'err', 'weak_password');
  end if;
  if nm = '' then nm := 'O‘qituvchi'; end if;
  update demo.settings set teacher_login = 'oqituvchi', teacher_hash = extensions.crypt(p_password, extensions.gen_salt('bf', 8)),
         teacher_name = nm, setup_hash = null, updated_at = now() where id = 1;
  delete from demo.sessions where role = 'teacher';
  delete from demo.login_attempts where k = 'setup';
  insert into demo.sessions(role, expires_at) values ('teacher', now() + interval '90 days') returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'name', nm);
end $$;

create or replace function demo.student_login(p_id text, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s demo.students; tok uuid; v_id text := btrim(coalesce(p_id, '')); v_k text;
begin
  v_k := 's:' || left(v_id, 8);
  if demo._locked(v_k) then return jsonb_build_object('ok', false, 'err', 'locked'); end if;
  select * into s from demo.students where id = v_id and active;
  if not found then
    perform extensions.crypt('0000', extensions.gen_salt('bf', 5));
    if v_id ~ '^[0-9]{5}$' then perform demo._failed(v_k); end if;
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  if extensions.crypt(btrim(coalesce(p_pin, '')), s.pin_hash) <> s.pin_hash then
    perform demo._failed(v_k);
    return jsonb_build_object('ok', false, 'err', 'bad_login');
  end if;
  delete from demo.login_attempts where k = v_k;
  delete from demo.sessions where expires_at < now();
  insert into demo.sessions(role, student_id, expires_at) values ('student', s.id, now() + interval '90 days') returning token into tok;
  return jsonb_build_object('ok', true, 'token', tok, 'id', s.id, 'name', s.full_name, 'group', s.group_name);
end $$;

-- opening the app renews the session, so a phone that is used stays signed in
create or replace function demo.whoami(p_token uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r record;
begin
  update demo.sessions s set expires_at = now() + interval '90 days'
   where s.token = p_token and s.expires_at > now() and s.expires_at < now() + interval '89 days';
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

revoke execute on function demo.teacher_signin(text) from public;
grant execute on function demo.teacher_signin(text) to anon, authenticated;
