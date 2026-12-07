-- Appli couple : schéma Supabase
-- À coller en une fois dans Supabase → SQL Editor → Run.
--
-- Principe de sécurité : les tables sont totalement fermées (RLS sans
-- aucune règle). Le site ne passe que par les fonctions ci-dessous, qui
-- ne renvoient JAMAIS les réponses brutes du partenaire : seulement les
-- matchs, calculés ici, côté serveur.

create table if not exists couples (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  welcome text,
  created_at timestamptz not null default now()
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples(id) on delete cascade,
  token uuid unique not null default gen_random_uuid(),
  name text not null,
  role smallint not null,              -- 1 = a créé l'espace, 2 = a rejoint
  created_at timestamptz not null default now(),
  unique (couple_id, role)
);

create table if not exists answers (
  member_id uuid not null references members(id) on delete cascade,
  question_id text not null,
  value smallint not null check (value between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key (member_id, question_id)
);

create table if not exists custom_questions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples(id) on delete cascade,
  author_id uuid not null references members(id) on delete cascade,
  text text not null,
  kind text not null check (kind in ('q','i')),
  created_at timestamptz not null default now()
);

alter table couples enable row level security;
alter table members enable row level security;
alter table answers enable row level security;
alter table custom_questions enable row level security;

revoke all on couples, members, answers, custom_questions from anon, authenticated;

-- Code couple : 8 caractères sans lettres ambiguës
create or replace function _new_code() returns text
language plpgsql set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  result text;
begin
  loop
    bytes := uuid_send(gen_random_uuid());
    result := '';
    for i in 0..7 loop
      result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from couples where code = result);
  end loop;
  return result;
end $$;

create or replace function _member(p_token uuid) returns members
language sql stable security definer set search_path = public as $$
  select * from members where token = p_token
$$;

create or replace function create_couple(p_name text, p_welcome text)
returns json language plpgsql security definer set search_path = public as $$
declare c couples; m members;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'Prénom manquant'; end if;
  insert into couples (code, welcome) values (_new_code(), left(p_welcome, 2000)) returning * into c;
  insert into members (couple_id, name, role) values (c.id, left(trim(p_name), 40), 1) returning * into m;
  return json_build_object('code', c.code, 'token', m.token);
end $$;

create or replace function get_invite(p_code text)
returns json language plpgsql stable security definer set search_path = public as $$
declare c couples;
begin
  select * into c from couples where code = upper(replace(p_code, '-', ''));
  if c.id is null then return null; end if;
  return json_build_object(
    'creator', (select name from members where couple_id = c.id and role = 1),
    'welcome', c.welcome,
    'full', (select count(*) from members where couple_id = c.id) >= 2
  );
end $$;

create or replace function join_couple(p_code text, p_name text)
returns json language plpgsql security definer set search_path = public as $$
declare c couples; m members;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'Prénom manquant'; end if;
  select * into c from couples where code = upper(replace(p_code, '-', '')) for update;
  if c.id is null then raise exception 'Code inconnu'; end if;
  if (select count(*) from members where couple_id = c.id) >= 2 then
    raise exception 'Cet espace est déjà complet';
  end if;
  insert into members (couple_id, name, role) values (c.id, left(trim(p_name), 40), 2) returning * into m;
  return json_build_object('code', c.code, 'token', m.token);
end $$;

-- Tout ce dont l'appli a besoin, pour la personne identifiée par son jeton.
create or replace function get_state(p_token uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare me members; other members; c couples;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  select * into c from couples where id = me.couple_id;
  select * into other from members where couple_id = me.couple_id and id <> me.id;
  return json_build_object(
    'me', json_build_object('name', me.name, 'role', me.role),
    'partner', case when other.id is null then null else json_build_object('name', other.name) end,
    'code', c.code,
    'welcome', c.welcome,
    'answers', coalesce((select json_object_agg(question_id, value) from answers where member_id = me.id), '{}'::json),
    'matches', coalesce((
      select json_agg(json_build_object('q', a.question_id, 'mine', a.value, 'theirs', b.value))
      from answers a join answers b on b.question_id = a.question_id
      where a.member_id = me.id and b.member_id = other.id
        and a.value >= 3 and b.value >= 3
    ), '[]'::json),
    'custom', coalesce((
      select json_agg(json_build_object('id', q.id, 'text', q.text, 'kind', q.kind, 'mine', q.author_id = me.id) order by q.created_at)
      from custom_questions q where q.couple_id = me.couple_id
    ), '[]'::json)
  );
end $$;

create or replace function set_answer(p_token uuid, p_qid text, p_value int)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if p_value is null then
    delete from answers where member_id = me.id and question_id = p_qid;
  else
    insert into answers (member_id, question_id, value) values (me.id, left(p_qid, 60), p_value)
    on conflict (member_id, question_id) do update set value = excluded.value, updated_at = now();
  end if;
end $$;

create or replace function add_question(p_token uuid, p_text text, p_kind text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me members; new_id uuid;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Question vide'; end if;
  if (select count(*) from custom_questions where couple_id = me.couple_id) >= 200 then
    raise exception 'Limite de questions atteinte';
  end if;
  insert into custom_questions (couple_id, author_id, text, kind)
  values (me.couple_id, me.id, left(trim(p_text), 240), p_kind) returning id into new_id;
  return new_id;
end $$;

create or replace function delete_question(p_token uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if not exists (select 1 from custom_questions where id = p_id and author_id = me.id) then
    raise exception 'Seul(e) l''auteur(e) peut supprimer cette question';
  end if;
  delete from answers where question_id = 'x:' || p_id::text
    and member_id in (select id from members where couple_id = me.couple_id);
  delete from custom_questions where id = p_id;
end $$;

create or replace function set_welcome(p_token uuid, p_text text)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null or me.role <> 1 then raise exception 'Non autorisé'; end if;
  update couples set welcome = left(p_text, 2000) where id = me.couple_id;
end $$;

revoke all on function _new_code(), _member(uuid) from public, anon, authenticated;
grant execute on function
  create_couple(text, text), get_invite(text), join_couple(text, text),
  get_state(uuid), set_answer(uuid, text, int), add_question(uuid, text, text),
  delete_question(uuid, uuid), set_welcome(uuid, text)
to anon, authenticated;
