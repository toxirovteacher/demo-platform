-- Demo platform · any subject (Dec 2026)
-- 1) The look and the subject come from settings: subject line, headline, tagline, colour (hue),
--    the sections students see (up to 12, each with a name and an icon) and the three paper-test question groups.
-- 2) Teachers upload new materials (lessons, flashcards, exercises, mock exams) for any subject.
--    Uploads are saved as drafts; the teacher reviews, approves and publishes them as before.
-- 3) A material that no map uses can be deleted.

alter table demo.settings
  add column if not exists subject text not null default '' check (length(subject) <= 60),
  add column if not exists headline text not null default '' check (length(headline) <= 120),
  add column if not exists tagline text not null default '' check (length(tagline) <= 240),
  add column if not exists hue int not null default 262 check (hue between 0 and 359),
  add column if not exists areas jsonb not null default '[{"id": 1, "name": "1-yo‘nalish", "icon": "book"}]'::jsonb,
  add column if not exists pgroups jsonb not null default '["1-guruh savollar", "2-guruh savollar", "3-guruh savollar"]'::jsonb;

-- ---------------------------------------------------------------- what every page reads first
create or replace function demo.app_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  with pub as (select mt.* from demo.materials mt
                where mt.role = 'study' and exists (select 1 from demo.maps m where not m.hidden and m.steps @> jsonb_build_array(jsonb_build_object('m', mt.id)))),
       sec as (select pub.id, x.v from pub, jsonb_array_elements(pub.content->'sections') x(v))
  select jsonb_build_object('brand', s.brand, 'teacher', s.teacher_name, 'ready', s.teacher_hash is not null, 'setup', s.setup_hash is not null,
    'subject', s.subject, 'headline', s.headline, 'tagline', s.tagline, 'hue', s.hue, 'areas', s.areas, 'pgroups', s.pgroups,
    'phone', s.contact_phone, 'tg', s.contact_tg, 'addr', s.contact_addr, 'about', s.about, 'photo', s.photo is not null,
    'guests', coalesce(btrim(s.guest_code), '') <> '',
    'quiz', exists (select 1 from demo.materials q where q.role = 'landing'),
    'counts', jsonb_build_object(
       'topics', (select count(*) from pub where pub.area > 0),
       'mocks', (select count(*) from sec where sec.v->>'kind' = 'mock'),
       'lessons', (select count(*) from sec where sec.v->>'kind' = 'lesson'),
       'questions', (select coalesce(sum(jsonb_array_length(sec.v->'questions')), 0) from sec where sec.v->>'kind' in ('exercise', 'mock')),
       'cards', (select coalesce(sum(jsonb_array_length(sec.v->'cards')), 0) from sec where sec.v->>'kind' = 'cards'),
       'students', (select count(*) from demo.students st where st.active and st.kind = 'student')),
    'materials', coalesce((select jsonb_agg(jsonb_build_object('title', pub.title, 'area', pub.area, 'note', pub.note, 'banner', pub.banner,
                     'kinds', (select jsonb_object_agg(k.kind, k.n) from (select sec.v->>'kind' as kind, count(*) as n from sec where sec.id = pub.id group by 1) k))
                   order by pub.area, pub.sort) from pub), '[]'::jsonb))
    from demo.settings s where s.id = 1
$$;

-- ---------------------------------------------------------------- teacher settings (look + subject added)
create or replace function demo.t_settings(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare st demo.settings;
begin
  perform demo._auth(p_token, 'teacher');
  select * into st from demo.settings where id = 1;
  return jsonb_build_object('brand', st.brand, 'teacher', st.teacher_name, 'show_rank', st.show_rank, 'guest_code', st.guest_code,
    'phone', st.contact_phone, 'tg', st.contact_tg, 'addr', st.contact_addr, 'about', st.about, 'photo', st.photo is not null,
    'subject', st.subject, 'headline', st.headline, 'tagline', st.tagline, 'hue', st.hue, 'areas', st.areas, 'pgroups', st.pgroups,
    'used_areas', coalesce((select jsonb_agg(distinct x.area) from (select area from demo.materials union select area from demo.maps) x where x.area > 0), '[]'::jsonb));
end $$;

create or replace function demo._valid_areas(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) between 1 and 12
     and not exists (select 1 from jsonb_array_elements(p) e(v)
                      where jsonb_typeof(e.v) <> 'object' or coalesce(e.v->>'id', '') !~ '^([1-9]|1[0-2])$'
                         or length(btrim(coalesce(e.v->>'name', ''))) not between 1 and 40
                         or coalesce(e.v->>'icon', '') !~ '^[a-z]{2,12}$')
     and (select count(distinct e.v->>'id') from jsonb_array_elements(p) e(v)) = jsonb_array_length(p)
$$;

create or replace function demo.t_settings_save(p_token uuid, p_set jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_b text := demo._clean(p_set->>'brand', 100); v_n text := demo._clean(p_set->>'teacher', 100);
        v_gc text := upper(demo._clean(p_set->>'guest_code', 40)); v_ph text := demo._clean(p_set->>'phone', 40);
        v_tg text := demo._clean(p_set->>'tg', 80); v_ad text := demo._clean(p_set->>'addr', 160); v_ab text := left(btrim(coalesce(p_set->>'about', '')), 600);
        v_su text := demo._clean(p_set->>'subject', 100); v_hl text := demo._clean(p_set->>'headline', 200); v_tl text := demo._clean(p_set->>'tagline', 400);
        v_hue int; v_ar jsonb; v_pg jsonb;
begin
  perform demo._auth(p_token, 'teacher');
  if length(v_b) < 1 or length(v_b) > 40 or length(v_n) > 60 then raise exception 'bad_input'; end if;
  if length(v_su) > 60 or length(v_hl) > 120 or length(v_tl) > 240 then raise exception 'bad_input'; end if;
  if v_gc <> '' and v_gc !~ '^[A-Z0-9-]{4,20}$' then raise exception 'bad_code'; end if;
  if v_ph <> '' and v_ph !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'bad_phone'; end if;
  v_tg := regexp_replace(v_tg, '^(https?://)?(t\.me/|telegram\.me/)?@?', '');
  if v_tg <> '' and v_tg !~ '^[A-Za-z0-9_]{4,40}$' then raise exception 'bad_tg'; end if;
  -- look: hue 0-359; sections: 1-12 named entries with unique ids; paper groups: exactly three names
  if p_set ? 'hue' then
    if coalesce(p_set->>'hue', '') !~ '^[0-9]{1,3}$' or (p_set->>'hue')::int > 359 then raise exception 'bad_input'; end if;
    v_hue := (p_set->>'hue')::int;
  end if;
  if p_set ? 'areas' then
    if not demo._valid_areas(p_set->'areas') then raise exception 'bad_areas_list'; end if;
    select jsonb_agg(jsonb_build_object('id', (e.v->>'id')::int, 'name', demo._clean(e.v->>'name', 40), 'icon', e.v->>'icon') order by e.o)
      into v_ar from jsonb_array_elements(p_set->'areas') with ordinality e(v, o);
    -- a section that still holds materials or maps cannot disappear
    if exists (select 1 from (select area from demo.materials union select area from demo.maps) x
                where x.area > 0 and not exists (select 1 from jsonb_array_elements(v_ar) a(v) where (a.v->>'id')::int = x.area)) then
      raise exception 'area_in_use';
    end if;
  end if;
  if p_set ? 'pgroups' then
    if jsonb_typeof(p_set->'pgroups') <> 'array' or jsonb_array_length(p_set->'pgroups') <> 3
       or exists (select 1 from jsonb_array_elements_text(p_set->'pgroups') g(t) where length(btrim(g.t)) not between 1 and 30) then
      raise exception 'bad_input';
    end if;
    select jsonb_agg(demo._clean(g.t, 30) order by g.o) into v_pg from jsonb_array_elements_text(p_set->'pgroups') with ordinality g(t, o);
  end if;
  update demo.settings set brand = v_b, teacher_name = v_n, show_rank = coalesce((p_set->>'show_rank')::boolean, show_rank),
         guest_code = nullif(v_gc, ''), contact_phone = nullif(v_ph, ''), contact_tg = nullif(v_tg, ''), contact_addr = nullif(v_ad, ''),
         about = nullif(v_ab, ''), subject = v_su, headline = v_hl, tagline = v_tl,
         hue = coalesce(v_hue, hue), areas = coalesce(v_ar, areas), pgroups = coalesce(v_pg, pgroups), updated_at = now() where id = 1;
  return demo.t_settings(p_token);
end $$;

-- ---------------------------------------------------------------- uploading materials for any subject
-- One checker for every section kind. Returns null when the content is fine, otherwise a short reason
-- ('3-bo‘lim: 5-savol javobi yo‘q') that the teacher panel shows next to the upload.
create or replace function demo._content_problem(p jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare sec jsonb; q jsonb; b jsonb; i int := 0; j int; ids text[] := '{}'; k text; n int;
begin
  if jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'sections') <> 'array' then return 'sections yo‘q'; end if;
  if jsonb_array_length(p->'sections') not between 1 and 20 then return 'bo‘limlar soni 1–20 bo‘lsin'; end if;
  for sec in select v from jsonb_array_elements(p->'sections') e(v) loop
    i := i + 1; k := sec->>'kind';
    if coalesce(sec->>'id', '') !~ '^[a-z0-9-]{1,20}$' then return i || '-bo‘lim: id noto‘g‘ri'; end if;
    if (sec->>'id') = any(ids) then return i || '-bo‘lim: id takrorlangan'; end if;
    ids := ids || (sec->>'id');
    if length(btrim(coalesce(sec->>'title', ''))) not between 1 and 120 then return i || '-bo‘lim: nomi yo‘q'; end if;
    if k = 'lesson' then
      if jsonb_typeof(sec->'blocks') <> 'array' or jsonb_array_length(sec->'blocks') not between 1 and 300 then return i || '-bo‘lim: dars matni yo‘q'; end if;
      j := 0;
      for b in select v from jsonb_array_elements(sec->'blocks') e(v) loop
        j := j + 1;
        if coalesce(b->>'k', '') not in ('p', 'h', 'art', 'list', 'note', 'img') then return i || '-bo‘lim, ' || j || '-blok: turi noma’lum'; end if;
        if b->>'k' in ('p', 'h', 'note') and length(btrim(coalesce(b->>'text', ''))) not between 1 and 8000 then return i || '-bo‘lim, ' || j || '-blok: matn yo‘q'; end if;
        if b->>'k' = 'art' and (jsonb_typeof(b->'paras') <> 'array' or jsonb_array_length(b->'paras') < 1) then return i || '-bo‘lim, ' || j || '-blok: matn yo‘q'; end if;
        if b->>'k' = 'list' and (jsonb_typeof(b->'items') <> 'array' or jsonb_array_length(b->'items') < 1) then return i || '-bo‘lim, ' || j || '-blok: ro‘yxat bo‘sh'; end if;
        if b->>'k' = 'img' and coalesce(b->>'src', '') !~ '^https://[^\s"<>]{4,600}$' then return i || '-bo‘lim, ' || j || '-blok: rasm havolasi https:// bilan boshlansin'; end if;
      end loop;
    elsif k = 'cards' then
      if jsonb_typeof(sec->'cards') <> 'array' or jsonb_array_length(sec->'cards') not between 1 and 300 then return i || '-bo‘lim: kartochka yo‘q'; end if;
      if exists (select 1 from jsonb_array_elements(sec->'cards') c(v) where length(btrim(coalesce(c.v->>'f', ''))) = 0 or length(btrim(coalesce(c.v->>'b', ''))) = 0) then
        return i || '-bo‘lim: har bir kartochkada old va orqa tomon bo‘lsin'; end if;
    elsif k in ('exercise', 'mock') then
      if jsonb_typeof(sec->'questions') <> 'array' or jsonb_array_length(sec->'questions') not between 1 and 150 then return i || '-bo‘lim: savol yo‘q'; end if;
      if k = 'mock' and coalesce(sec->>'minutes', '') !~ '^[0-9]{1,3}$' then return i || '-bo‘lim: mock vaqti (daqiqa) yo‘q'; end if;
      j := 0;
      for q in select v from jsonb_array_elements(sec->'questions') e(v) loop
        j := j + 1;
        if length(btrim(coalesce(q->>'q', ''))) = 0 then return i || '-bo‘lim, ' || j || '-savol: matn yo‘q'; end if;
        if jsonb_typeof(q->'o') = 'array' then
          n := jsonb_array_length(q->'o');
          if n not between 2 and 4 then return i || '-bo‘lim, ' || j || '-savol: 2–4 ta variant bo‘lsin'; end if;
          if k = 'mock' and coalesce(q->>'answer', '') !~ ('^[A-' || chr(64 + n) || ']$') then return i || '-bo‘lim, ' || j || '-savol: to‘g‘ri javob harfi yo‘q'; end if;
          if k = 'exercise' and (coalesce(q->>'a', '') !~ '^[0-3]$' or (q->>'a')::int >= n) then return i || '-bo‘lim, ' || j || '-savol: to‘g‘ri javob belgilanmagan'; end if;
        elsif k = 'exercise' and q->>'t' = 'tf' then
          if jsonb_typeof(q->'a') <> 'boolean' then return i || '-bo‘lim, ' || j || '-savol: to‘g‘ri yoki noto‘g‘ri ekanini yozing'; end if;
        else
          if jsonb_typeof(q->'accept') <> 'array' or jsonb_array_length(q->'accept') < 1 then return i || '-bo‘lim, ' || j || '-savol: qabul qilinadigan javob yo‘q'; end if;
        end if;
      end loop;
    else
      return i || '-bo‘lim: turi noma’lum (' || coalesce(k, '') || ')';
    end if;
  end loop;
  return null;
end $$;

create or replace function demo.t_material_save(p_token uuid, p_mat jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text := lower(btrim(coalesce(p_mat->>'id', ''))); v_title text := demo._clean(p_mat->>'title', 200);
        v_role text := coalesce(nullif(p_mat->>'role', ''), 'study'); v_area int; v_xp int; v_note text := left(demo._clean(p_mat->>'note', 400), 300);
        v_banner text := coalesce(nullif(p_mat->>'banner', ''), 'emerald'); v_content jsonb := p_mat->'content'; v_steps jsonb; v_prob text;
        v_base text; v_try text; v_n int := 1; v_new boolean;
begin
  perform demo._auth(p_token, 'teacher');
  if length(v_title) < 2 or length(v_title) > 80 then raise exception 'bad_title'; end if;
  if v_role not in ('study', 'landing') then raise exception 'bad_input'; end if;
  if coalesce(p_mat->>'area', '0') !~ '^[0-9]{1,2}$' or coalesce(p_mat->>'xp', '10') !~ '^[0-9]{1,3}$' then raise exception 'bad_input'; end if;
  v_area := coalesce((p_mat->>'area')::int, 0); v_xp := coalesce((p_mat->>'xp')::int, 10);
  if v_area > 12 or v_xp < 1 or v_xp > 200 then raise exception 'bad_input'; end if;
  if v_area > 0 and not exists (select 1 from demo.settings s, jsonb_array_elements(s.areas) a(v) where s.id = 1 and (a.v->>'id')::int = v_area) then
    raise exception 'bad_area'; end if;
  if v_banner not in ('emerald', 'teal', 'sky', 'rose', 'amber', 'violet', 'ink') then v_banner := 'violet'; end if;
  v_prob := demo._content_problem(v_content);
  if v_prob is not null then raise exception 'bad_content: %', v_prob; end if;
  if v_role = 'landing' and (jsonb_array_length(v_content->'sections') <> 1 or v_content->'sections'->0->>'kind' <> 'exercise'
       or exists (select 1 from jsonb_array_elements(v_content->'sections'->0->'questions') q(v) where jsonb_typeof(q.v->'o') <> 'array')) then
    raise exception 'bad_content: bosh sahifa sinovi faqat variantli savollardan iborat bitta mashq bo‘lsin';
  end if;
  -- the journey: one step per section, in order (the teacher can still build other maps from it)
  select jsonb_agg(jsonb_build_object('t', left(coalesce(nullif(btrim(coalesce(st.v->>'t', '')), ''), sec.v->>'title'), 80), 'x', sec.v->>'id') order by sec.o)
    into v_steps
    from jsonb_array_elements(v_content->'sections') with ordinality sec(v, o)
    left join jsonb_array_elements(coalesce(p_mat->'steps', '[]'::jsonb)) st(v) on st.v->>'x' = sec.v->>'id';
  if v_role = 'landing' then v_steps := '[]'::jsonb; end if;
  v_new := v_id = '' or not exists (select 1 from demo.materials m where m.id = v_id);
  if v_id = '' then
    v_base := btrim(regexp_replace(lower(translate(v_title, 'ʻʼ‘’''`´ЎўҚқҒғҲҳ', '')), '[^a-z0-9]+', '-', 'g'), '-');
    if length(v_base) < 2 then v_base := 'material'; end if;
    v_base := btrim(left(v_base, 32), '-'); v_try := v_base;
    while exists (select 1 from demo.materials m where m.id = v_try) loop v_n := v_n + 1; v_try := left(v_base, 30) || '-' || v_n; end loop;
    v_id := v_try;
  elsif v_id !~ '^[a-z0-9-]{2,40}$' then raise exception 'bad_input';
  end if;
  if v_new then
    insert into demo.materials(id, title, area, role, note, banner, content, steps, xp, status, sort)
      values (v_id, v_title, v_area, v_role, v_note, v_banner, v_content, v_steps, v_xp, 'draft',
              coalesce((select max(m.sort) + 1 from demo.materials m), 1));
  else
    update demo.materials set title = v_title, area = v_area, role = v_role, note = v_note, banner = v_banner, content = v_content,
           steps = v_steps, xp = v_xp, status = 'draft' where id = v_id;
  end if;
  return jsonb_build_object('id', v_id, 'new', v_new, 'steps', jsonb_array_length(v_steps));
end $$;

create or replace function demo.t_material_delete(p_token uuid, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform demo._auth(p_token, 'teacher');
  if exists (select 1 from demo.maps m where m.steps @> jsonb_build_array(jsonb_build_object('m', p_id))) then raise exception 'in_use'; end if;
  delete from demo.materials where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- the teacher's full view of one material now also returns note, XP and colour (the upload page edits them)
create or replace function demo.t_material(p_token uuid, p_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare mt demo.materials;
begin
  perform demo._auth(p_token, 'teacher');
  select * into mt from demo.materials where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return jsonb_build_object('id', mt.id, 'title', mt.title, 'area', mt.area, 'role', mt.role, 'content', mt.content, 'status', mt.status,
                            'steps', mt.steps, 'note', mt.note, 'xp', mt.xp, 'banner', mt.banner,
                            'maps', (select count(*) from demo.maps m where m.steps @> jsonb_build_array(jsonb_build_object('m', mt.id))),
                            'who', jsonb_build_object('id', 'USTOZ', 'name', 'Ustoz'));
end $$;

revoke execute on function demo._content_problem(jsonb), demo._valid_areas(jsonb) from public, anon, authenticated;
grant execute on function demo.app_info(), demo.t_settings(uuid), demo.t_settings_save(uuid, jsonb), demo.t_material(uuid, text),
  demo.t_material_save(uuid, jsonb), demo.t_material_delete(uuid, text) to anon, authenticated;
