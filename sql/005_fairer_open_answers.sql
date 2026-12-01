-- Demo platform · fairer checking of written answers (30 Nov 2026).
-- Before: an answer had to match exactly, so "30yosh", "50 kishi", "1oy" or "70 yil" were marked wrong when the
-- accepted answer was "30", "50", "bir oy" or "70". Now:
--   * number words count as digits: "bir oy" = "1 oy", "o'n besh" = "15", "o'ttiz" = "30";
--   * a number may be written with or without its unit, joined or apart: "30", "30 yosh", "30yosh";
--   * a correct number followed by an explanation still counts ("4 turga: ...");
--   * a different unit is still wrong ("1 yil" is not "1 oy"), and so is a different number.

-- turns Uzbek number words into digits in an already normalised answer (_norm removes apostrophes: o'n -> on)
create or replace function demo._numify(t text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  u constant jsonb := '{"bir":1,"ikki":2,"uch":3,"tort":4,"besh":5,"olti":6,"yetti":7,"sakkiz":8,"toqqiz":9}';
  d constant jsonb := '{"on":10,"yigirma":20,"ottiz":30,"qirq":40,"ellik":50,"oltmish":60,"yetmish":70,"sakson":80,"toqson":90}';
  w text; o text[] := '{}'; acc int := null;
begin
  -- "30yosh" -> "30 yosh", "a1" -> "a 1"
  t := regexp_replace(regexp_replace(coalesce(t, ''), '([0-9])([a-z])', '\1 \2', 'g'), '([a-z])([0-9])', '\1 \2', 'g');
  foreach w in array regexp_split_to_array(btrim(t), '\s+') loop
    if w = '' then continue; end if;
    if d ? w then
      if acc is not null then o := o || acc::text; end if;
      acc := (d->>w)::int;
    elsif u ? w then
      if acc is not null and acc between 10 and 90 and acc % 10 = 0 then
        o := o || (acc + (u->>w)::int)::text; acc := null;
      else
        if acc is not null then o := o || acc::text; end if;
        acc := (u->>w)::int;
      end if;
    elsif w = 'yuz' then
      if acc is not null and acc between 1 and 9 then acc := acc * 100;
      else
        if acc is not null then o := o || acc::text; end if;
        acc := 100;
      end if;
    else
      if acc is not null then o := o || acc::text; acc := null; end if;
      o := o || w;
    end if;
  end loop;
  if acc is not null then o := o || acc::text; end if;
  return array_to_string(o, ' ');
end $$;

-- is a written answer the same as one accepted answer?
create or replace function demo._ans_ok(p_given text, p_acc text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  g text := demo._numify(demo._norm(p_given));
  a text := demo._numify(demo._norm(p_acc));
  num constant text := '[0-9]+([.,:][0-9]+)?';
  ng text; na text; ug text; ua text;
begin
  if g = '' then return false; end if;
  if g = a then return true; end if;
  -- both must start with a number and contain no other number
  ng := substring(g from '^([0-9]+(?:[.,:][0-9]+)?)');
  na := substring(a from '^([0-9]+(?:[.,:][0-9]+)?)');
  if ng is null or na is null then return false; end if;
  if (select count(*) from regexp_matches(g, num, 'g')) <> 1 or (select count(*) from regexp_matches(a, num, 'g')) <> 1 then return false; end if;
  -- same value ("8.00" = "8:00" = "8")
  if translate(ng, ',:', '..')::numeric <> translate(na, ',:', '..')::numeric then return false; end if;
  -- the word right after the number is the unit: missing on either side is fine, a different one is not
  ug := substring(g from '^[^ ]+ ([^ ]+)');
  ua := substring(a from '^[^ ]+ ([^ ]+)');
  return ua is null or ug is null or left(ug, length(ua)) = ua;
end $$;

revoke execute on function demo._numify(text), demo._ans_ok(text, text) from public, anon, authenticated;

-- the mock scorer, unchanged except for the line that compares written answers
create or replace function demo.s_mock_submit(p_token uuid, p_id uuid, p_material text, p_section text, p_answers jsonb, p_secs int, p_map uuid, p_step int) returns jsonb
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
      v_ok := exists (select 1 from jsonb_array_elements_text(q->'accept') acc where demo._ans_ok(v_given, acc));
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

