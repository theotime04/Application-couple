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

-- Ajouts des versions suivantes (sans effet si déjà présents)
alter table answers add column if not exists note text;            -- mot révélé seulement en cas de match
alter table custom_questions add column if not exists cat text;    -- thème choisi par l'auteur
update custom_questions set cat = case when kind = 'i' then 'i1' else 'so' end where cat is null;

-- Propositions « miroir » : donner / recevoir. Le match se fait en croisé.
create table if not exists question_pairs (qid text primary key, other text not null);
alter table question_pairs enable row level security;
revoke all on question_pairs from anon, authenticated;
insert into question_pairs (qid, other)
select a, b from (values
  ('i103','i104'),('i205','i206'),('i219','i220'),('i234','i235'),('i237','i238'),('i242','i243'),
  ('i306','i307'),('i310','i311'),('i313','i314'),('i326','i327'),('i329','i330'),('i337','i338'),
  ('i344','i345'),('i403','i404'),('i417','i418'),('i426','i427'),('i428','i429'),('i430','i431'),
  ('i432','i433'),('i434','i435'),('i439','i440')) v(a, b)
union all
select b, a from (values
  ('i103','i104'),('i205','i206'),('i219','i220'),('i234','i235'),('i237','i238'),('i242','i243'),
  ('i306','i307'),('i310','i311'),('i313','i314'),('i326','i327'),('i329','i330'),('i337','i338'),
  ('i344','i345'),('i403','i404'),('i417','i418'),('i426','i427'),('i428','i429'),('i430','i431'),
  ('i432','i433'),('i434','i435'),('i439','i440')) v(a, b)
on conflict (qid) do update set other = excluded.other;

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
    'notes', coalesce((select json_object_agg(question_id, note) from answers where member_id = me.id and note is not null), '{}'::json),
    -- Match : même proposition, ou proposition miroir (donner / recevoir).
    -- Le mot du partenaire n'est transmis que pour un match.
    'matches', coalesce((
      select json_agg(json_build_object('q', a.question_id, 'mine', a.value, 'tq', b.question_id, 'theirs', b.value, 'note', b.note))
      from answers a
      left join question_pairs p on p.qid = a.question_id
      join answers b on b.question_id = coalesce(p.other, a.question_id)
      where a.member_id = me.id and b.member_id = other.id
        and a.value >= 3 and b.value >= 3
    ), '[]'::json),
    'custom', coalesce((
      select json_agg(json_build_object('id', q.id, 'text', q.text, 'cat', q.cat, 'mine', q.author_id = me.id) order by q.created_at)
      from custom_questions q where q.couple_id = me.couple_id
    ), '[]'::json),
    'can_add', not exists (
      select 1 from custom_questions q where q.author_id = me.id
        and (q.created_at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date)
  );
end $$;

drop function if exists set_answer(uuid, text, int);
create or replace function set_answer(p_token uuid, p_qid text, p_value int, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if p_value is null then
    delete from answers where member_id = me.id and question_id = p_qid;
  else
    insert into answers (member_id, question_id, value, note)
    values (me.id, left(p_qid, 60), p_value, nullif(trim(left(p_note, 300)), ''))
    on conflict (member_id, question_id) do update set value = excluded.value, note = excluded.note, updated_at = now();
  end if;
end $$;

-- Une seule question personnelle par jour et par personne.
drop function if exists add_question(uuid, text, text);
create function add_question(p_token uuid, p_text text, p_cat text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me members; new_id uuid;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Question vide'; end if;
  if p_cat not in ('so','ma','pr','co','i1','i2','i3','i4') then raise exception 'Thème inconnu'; end if;
  if exists (select 1 from custom_questions q where q.author_id = me.id
      and (q.created_at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date) then
    raise exception 'Tu as déjà proposé ta question du jour. Reviens demain !';
  end if;
  insert into custom_questions (couple_id, author_id, text, kind, cat)
  values (me.couple_id, me.id, left(trim(p_text), 240), case when p_cat like 'i%' then 'i' else 'q' end, p_cat) returning id into new_id;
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
  get_state(uuid), set_answer(uuid, text, int, text), add_question(uuid, text, text),
  delete_question(uuid, uuid), set_welcome(uuid, text)
to anon, authenticated;

-- ============================================================
-- Version 3 : miroirs supplémentaires, matchs réalisés, épingles,
-- discussion par match, départ de l'espace.
-- ============================================================
insert into question_pairs (qid, other)
select a, b from (values
  ('i113','i151'),('i116','i152'),('i121','i153'),('i125','i154'),('i126','i155'),('i127','i156'),('i128','i157'),('i131','i158'),('i136','i159'),('i137','i160'),('i141','i161'),('i142','i162'),('i147','i163'),('i226','i251'),('i227','i252'),('i228','i253'),('i229','i254'),('i230','i255'),('i231','i256'),('i232','i257'),('i233','i258'),('i245','i259'),('i246','i260'),('i248','i261'),('i213','i262'),('i340','i351'),('i339','i352'),('i341','i353'),('i408','i451'),('i441','i452')) v(a, b)
union all
select b, a from (values
  ('i113','i151'),('i116','i152'),('i121','i153'),('i125','i154'),('i126','i155'),('i127','i156'),('i128','i157'),('i131','i158'),('i136','i159'),('i137','i160'),('i141','i161'),('i142','i162'),('i147','i163'),('i226','i251'),('i227','i252'),('i228','i253'),('i229','i254'),('i230','i255'),('i231','i256'),('i232','i257'),('i233','i258'),('i245','i259'),('i246','i260'),('i248','i261'),('i213','i262'),('i340','i351'),('i339','i352'),('i341','i353'),('i408','i451'),('i441','i452')) v(a, b)
on conflict (qid) do update set other = excluded.other;

create table if not exists match_meta (
  couple_id uuid not null references couples(id) on delete cascade,
  key text not null,
  done_at timestamptz,
  pin1 boolean not null default false,
  pin2 boolean not null default false,
  primary key (couple_id, key)
);
create table if not exists match_messages (
  id bigint generated always as identity primary key,
  couple_id uuid not null references couples(id) on delete cascade,
  key text not null,
  author_id uuid not null references members(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists match_messages_idx on match_messages (couple_id, key, created_at);
alter table match_meta enable row level security;
alter table match_messages enable row level security;
revoke all on match_meta, match_messages from anon, authenticated;

-- Les matchs d'une personne. « key » identifie le match pour le couple
-- (la proposition vue du côté de la personne qui a créé l'espace).
create or replace function _matches(p_me uuid)
returns table (q text, mine int, tq text, theirs int, note text, key text)
language sql stable security definer set search_path = public as $$
  select a.question_id, a.value::int, b.question_id, b.value::int, b.note,
         case when me.role = 1 then a.question_id else b.question_id end
  from members me
  join members other on other.couple_id = me.couple_id and other.id <> me.id
  join answers a on a.member_id = me.id
  left join question_pairs p on p.qid = a.question_id
  join answers b on b.member_id = other.id and b.question_id = coalesce(p.other, a.question_id)
  where me.id = p_me and a.value >= 3 and b.value >= 3
$$;
revoke all on function _matches(uuid) from public, anon, authenticated;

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
    'notes', coalesce((select json_object_agg(question_id, note) from answers where member_id = me.id and note is not null), '{}'::json),
    'matches', coalesce((
      select json_agg(json_build_object(
        'q', m.q, 'mine', m.mine, 'tq', m.tq, 'theirs', m.theirs, 'note', m.note, 'key', m.key,
        'done_at', mm.done_at,
        'pin_mine', coalesce(case when me.role = 1 then mm.pin1 else mm.pin2 end, false),
        'pin_theirs', coalesce(case when me.role = 1 then mm.pin2 else mm.pin1 end, false),
        'msgs', coalesce((
          select json_agg(json_build_object('mine', x.author_id = me.id, 'body', x.body, 'at', x.created_at) order by x.created_at)
          from match_messages x where x.couple_id = me.couple_id and x.key = m.key), '[]'::json)))
      from _matches(me.id) m
      left join match_meta mm on mm.couple_id = me.couple_id and mm.key = m.key
    ), '[]'::json),
    'custom', coalesce((
      select json_agg(json_build_object('id', q.id, 'text', q.text, 'cat', q.cat, 'mine', q.author_id = me.id) order by q.created_at)
      from custom_questions q where q.couple_id = me.couple_id
    ), '[]'::json),
    'can_add', not exists (
      select 1 from custom_questions q where q.author_id = me.id
        and (q.created_at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date)
  );
end $$;

-- Marquer un match comme réalisé ('done') ou l'épingler ('pin').
create or replace function set_match_flag(p_token uuid, p_key text, p_flag text, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if not exists (select 1 from _matches(me.id) m where m.key = p_key) then raise exception 'Ce match n''existe plus'; end if;
  insert into match_meta (couple_id, key) values (me.couple_id, p_key) on conflict do nothing;
  if p_flag = 'done' then
    update match_meta set done_at = case when p_on then now() else null end where couple_id = me.couple_id and key = p_key;
  elsif p_flag = 'pin' then
    update match_meta set pin1 = case when me.role = 1 then p_on else pin1 end,
                          pin2 = case when me.role = 2 then p_on else pin2 end
    where couple_id = me.couple_id and key = p_key;
  else
    raise exception 'Action inconnue';
  end if;
end $$;

create or replace function post_message(p_token uuid, p_key text, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if coalesce(trim(p_body), '') = '' then raise exception 'Message vide'; end if;
  if not exists (select 1 from _matches(me.id) m where m.key = p_key) then raise exception 'Ce match n''existe plus'; end if;
  if (select count(*) from match_messages where couple_id = me.couple_id and key = p_key) >= 300 then
    raise exception 'Cette discussion est pleine';
  end if;
  insert into match_messages (couple_id, key, author_id, body) values (me.couple_id, p_key, me.id, left(trim(p_body), 500));
end $$;

-- Quitter l'espace : efface mes réponses, mes mots, mes questions et les discussions.
create or replace function delete_me(p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  delete from match_messages where couple_id = me.couple_id;
  delete from match_meta where couple_id = me.couple_id;
  delete from members where id = me.id;
  if not exists (select 1 from members where couple_id = me.couple_id) then
    delete from couples where id = me.couple_id;
  end if;
end $$;

-- Rejoindre : prend la place libre (utile si la personne qui a créé l'espace est partie).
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
  insert into members (couple_id, name, role)
  values (c.id, left(trim(p_name), 40), case when exists (select 1 from members where couple_id = c.id and role = 1) then 2 else 1 end)
  returning * into m;
  return json_build_object('code', c.code, 'token', m.token);
end $$;

create or replace function get_invite(p_code text)
returns json language plpgsql stable security definer set search_path = public as $$
declare c couples;
begin
  select * into c from couples where code = upper(replace(p_code, '-', ''));
  if c.id is null then return null; end if;
  return json_build_object(
    'creator', (select name from members where couple_id = c.id order by role limit 1),
    'welcome', c.welcome,
    'full', (select count(*) from members where couple_id = c.id) >= 2
  );
end $$;

grant execute on function set_match_flag(uuid, text, text, boolean), post_message(uuid, text, text), delete_me(uuid) to anon, authenticated;

-- ============================================================
-- Version 4 : notifications sur le téléphone (Web Push).
-- Les envois passent par la fonction Edge « notify ».
-- ============================================================
create table if not exists push_subs (
  id bigint generated always as identity primary key,
  member_id uuid not null references members(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create table if not exists push_log (
  member_id uuid not null references members(id) on delete cascade,
  kind text not null,
  last_at timestamptz not null,
  primary key (member_id, kind)
);
create table if not exists app_secrets (name text primary key, value text not null);
alter table push_subs enable row level security;
alter table push_log enable row level security;
alter table app_secrets enable row level security;
revoke all on push_subs, push_log, app_secrets from anon, authenticated;

create or replace function save_push_sub(p_token uuid, p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'Abonnement invalide'; end if;
  insert into push_subs (member_id, endpoint, p256dh, auth) values (me.id, p_endpoint, left(p_p256dh, 200), left(p_auth, 100))
  on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from push_subs where member_id = me.id and id not in (
    select id from push_subs where member_id = me.id order by created_at desc limit 5);
end $$;

create or replace function delete_push_sub(p_token uuid, p_endpoint text)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  delete from push_subs where member_id = me.id and endpoint = p_endpoint;
end $$;

-- Décide s'il faut prévenir le partenaire, et sur quels appareils.
--   message : à chaque message, au plus une notification par minute
--   match   : au plus une notification toutes les 6 heures, sans aucun détail
-- Réservé à la fonction Edge (rôle service_role).
create or replace function push_targets(p_token uuid, p_kind text, p_key text)
returns json language plpgsql security definer set search_path = public as $$
declare me members; other members; gap interval; msg text; last timestamptz;
begin
  me := _member(p_token);
  if me.id is null then return null; end if;
  select * into other from members where couple_id = me.couple_id and id <> me.id;
  if other.id is null then return null; end if;
  if p_kind = 'message' then
    if not exists (select 1 from match_messages where couple_id = me.couple_id and key = p_key
        and author_id = me.id and created_at > now() - interval '2 minutes') then return null; end if;
    gap := interval '1 minute';
    msg := me.name || ' t''a écrit à propos d''une de vos envies';
  elsif p_kind = 'match' then
    if not exists (select 1 from _matches(me.id) m where m.key = p_key) then return null; end if;
    gap := interval '6 hours';
    msg := 'De nouvelles envies partagées vous attendent';
  else
    return null;
  end if;
  select last_at into last from push_log where member_id = other.id and kind = p_kind;
  if last is not null and last > now() - gap then return null; end if;
  insert into push_log (member_id, kind, last_at) values (other.id, p_kind, now())
  on conflict (member_id, kind) do update set last_at = excluded.last_at;
  return json_build_object('title', 'Entre nous', 'body', msg, 'tag', p_kind,
    'subs', coalesce((select json_agg(json_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth))
                      from push_subs where member_id = other.id), '[]'::json));
end $$;

revoke all on function push_targets(uuid, text, text) from public, anon, authenticated;
grant execute on function push_targets(uuid, text, text), _matches(uuid), _member(uuid) to service_role;
grant all on push_subs, app_secrets to service_role;
grant execute on function save_push_sub(uuid, text, text, text), delete_push_sub(uuid, text) to anon, authenticated;

-- ============================================================
-- Version 5 : nouveau jeu de questions, choix entre deux options,
-- situation du couple (configurateur).
-- ============================================================
alter table couples add column if not exists config jsonb;
update custom_questions set cat = 'so' where cat = 'pr';

-- Miroirs du nouveau jeu de questions (remplace les anciens).
delete from question_pairs;
insert into question_pairs (qid, other)
select a, b from (values ('ma05','ma06'),('ma26','ma27'),('co01','co02'),('co04','co05'),('co06','co07'),('co10','co11'),('co12','co13'),('co16','co17'),('co21','co22'),('co29','co30'),('en04','en05'),('i101','i102'),('i105','i106'),('i109','i110'),('i112','i113'),('i116','i117'),('i120','i121'),('i124','i125'),('i201','i202'),('i204','i205'),('i206','i207'),('i209','i210'),('i212','i213'),('i215','i216'),('i218','i219'),('i222','i223'),('i226','i227'),('i231','i232'),('i301','i302'),('i304','i305'),('i307','i308'),('i309','i310'),('i312','i313'),('i315','i316'),('i320','i321'),('i322','i323'),('i325','i326'),('i330','i331'),('i401','i402'),('i404','i405'),('i415','i416'),('i417','i418'),('i419','i420'),('i422','i423'),('i425','i426'),('i428','i429')) v(a, b)
union all
select b, a from (values ('ma05','ma06'),('ma26','ma27'),('co01','co02'),('co04','co05'),('co06','co07'),('co10','co11'),('co12','co13'),('co16','co17'),('co21','co22'),('co29','co30'),('en04','en05'),('i101','i102'),('i105','i106'),('i109','i110'),('i112','i113'),('i116','i117'),('i120','i121'),('i124','i125'),('i201','i202'),('i204','i205'),('i206','i207'),('i209','i210'),('i212','i213'),('i215','i216'),('i218','i219'),('i222','i223'),('i226','i227'),('i231','i232'),('i301','i302'),('i304','i305'),('i307','i308'),('i309','i310'),('i312','i313'),('i315','i316'),('i320','i321'),('i322','i323'),('i325','i326'),('i330','i331'),('i401','i402'),('i404','i405'),('i415','i416'),('i417','i418'),('i419','i420'),('i422','i423'),('i425','i426'),('i428','i429')) v(a, b);

-- Situation du couple : logement (E ensemble, S séparément, D à distance),
-- ancienneté (1, 2, 3) et âges des enfants à la maison (b, p, e, a).
create or replace function _clean_config(p jsonb, p_by text) returns jsonb
language sql immutable as $$
  select case when p is null then null else jsonb_build_object(
    'home', case when p->>'home' in ('E','S','D') then p->>'home' else 'E' end,
    'since', case when p->>'since' in ('1','2','3') then p->>'since' else '2' end,
    'kids', coalesce((select jsonb_agg(distinct k) from jsonb_array_elements_text(
              case when jsonb_typeof(p->'kids') = 'array' then p->'kids' else '[]'::jsonb end) k
              where k in ('b','p','e','a')), '[]'::jsonb),
    'by', p_by, 'at', now()) end
$$;

drop function if exists create_couple(text, text);
create or replace function create_couple(p_name text, p_welcome text, p_config jsonb default null)
returns json language plpgsql security definer set search_path = public as $$
declare c couples; m members;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'Prénom manquant'; end if;
  insert into couples (code, welcome, config)
  values (_new_code(), left(p_welcome, 2000), _clean_config(p_config, left(trim(p_name), 40))) returning * into c;
  insert into members (couple_id, name, role) values (c.id, left(trim(p_name), 40), 1) returning * into m;
  return json_build_object('code', c.code, 'token', m.token);
end $$;

-- Chacun des deux peut modifier la situation ; le nom et la date sont visibles par les deux.
create or replace function set_config(p_token uuid, p_config jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if p_config is null then raise exception 'Situation manquante'; end if;
  update couples set config = _clean_config(p_config, me.name) where id = me.couple_id;
end $$;

create or replace function get_invite(p_code text)
returns json language plpgsql stable security definer set search_path = public as $$
declare c couples;
begin
  select * into c from couples where code = upper(replace(p_code, '-', ''));
  if c.id is null then return null; end if;
  return json_build_object(
    'creator', (select name from members where couple_id = c.id order by role limit 1),
    'welcome', c.welcome,
    'config', c.config,
    'full', (select count(*) from members where couple_id = c.id) >= 2
  );
end $$;

-- Match : deux envies (au moins « curieux »), ou le même choix pour une question à deux options (id en c_).
create or replace function _matches(p_me uuid)
returns table (q text, mine int, tq text, theirs int, note text, key text)
language sql stable security definer set search_path = public as $$
  select a.question_id, a.value::int, b.question_id, b.value::int, b.note,
         case when me.role = 1 then a.question_id else b.question_id end
  from members me
  join members other on other.couple_id = me.couple_id and other.id <> me.id
  join answers a on a.member_id = me.id
  left join question_pairs p on p.qid = a.question_id
  join answers b on b.member_id = other.id and b.question_id = coalesce(p.other, a.question_id)
  where me.id = p_me
    and case when left(a.question_id, 2) = 'c_' then a.value = b.value and a.value in (1, 2)
             else a.value >= 3 and b.value >= 3 end
$$;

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
    'config', c.config,
    'answers', coalesce((select json_object_agg(question_id, value) from answers where member_id = me.id), '{}'::json),
    'notes', coalesce((select json_object_agg(question_id, note) from answers where member_id = me.id and note is not null), '{}'::json),
    'matches', coalesce((
      select json_agg(json_build_object(
        'q', m.q, 'mine', m.mine, 'tq', m.tq, 'theirs', m.theirs, 'note', m.note, 'key', m.key,
        'done_at', mm.done_at,
        'pin_mine', coalesce(case when me.role = 1 then mm.pin1 else mm.pin2 end, false),
        'pin_theirs', coalesce(case when me.role = 1 then mm.pin2 else mm.pin1 end, false),
        'msgs', coalesce((
          select json_agg(json_build_object('mine', x.author_id = me.id, 'body', x.body, 'at', x.created_at) order by x.created_at)
          from match_messages x where x.couple_id = me.couple_id and x.key = m.key), '[]'::json)))
      from _matches(me.id) m
      left join match_meta mm on mm.couple_id = me.couple_id and mm.key = m.key
    ), '[]'::json),
    'custom', coalesce((
      select json_agg(json_build_object('id', q.id, 'text', q.text, 'cat', q.cat, 'mine', q.author_id = me.id) order by q.created_at)
      from custom_questions q where q.couple_id = me.couple_id
    ), '[]'::json),
    'can_add', not exists (
      select 1 from custom_questions q where q.author_id = me.id
        and (q.created_at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date)
  );
end $$;

create or replace function add_question(p_token uuid, p_text text, p_cat text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me members; new_id uuid;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Question vide'; end if;
  if p_cat not in ('so','ma','co','en','i1','i2','i3','i4') then raise exception 'Thème inconnu'; end if;
  if exists (select 1 from custom_questions q where q.author_id = me.id
      and (q.created_at at time zone 'Europe/Paris')::date = (now() at time zone 'Europe/Paris')::date) then
    raise exception 'Tu as déjà proposé ta question du jour. Reviens demain !';
  end if;
  insert into custom_questions (couple_id, author_id, text, kind, cat)
  values (me.couple_id, me.id, left(trim(p_text), 240), case when p_cat like 'i%' then 'i' else 'q' end, p_cat) returning id into new_id;
  return new_id;
end $$;

revoke all on function _clean_config(jsonb, text) from public, anon, authenticated;
grant execute on function create_couple(text, text, jsonb), set_config(uuid, jsonb) to anon, authenticated;

-- Miroirs ajoutés avec le deuxième lot de questions.
insert into question_pairs (qid, other)
select a, b from (values ('so37','so38'),('ma37','ma38'),('co32','co33'),('co35','co36'),('co39','co40'),('co45','co46'),('co52','co53'),('en25','en26'),('en39','en40'),('i129','i130'),('i132','i133'),('i135','i136'),('i139','i140'),('i142','i143'),('i150','i151'),('i233','i234'),('i236','i237'),('i240','i241'),('i243','i244'),('i246','i247'),('i250','i251'),('i254','i255'),('i333','i334'),('i336','i337'),('i340','i341'),('i344','i345'),('i348','i349'),('i353','i354'),('i356','i357'),('i430','i431'),('i432','i433'),('i434','i435'),('i437','i438'),('i440','i441'),('i443','i444'),('i448','i449'),('i452','i453')) v(a, b)
union all
select b, a from (values ('so37','so38'),('ma37','ma38'),('co32','co33'),('co35','co36'),('co39','co40'),('co45','co46'),('co52','co53'),('en25','en26'),('en39','en40'),('i129','i130'),('i132','i133'),('i135','i136'),('i139','i140'),('i142','i143'),('i150','i151'),('i233','i234'),('i236','i237'),('i240','i241'),('i243','i244'),('i246','i247'),('i250','i251'),('i254','i255'),('i333','i334'),('i336','i337'),('i340','i341'),('i344','i345'),('i348','i349'),('i353','i354'),('i356','i357'),('i430','i431'),('i432','i433'),('i434','i435'),('i437','i438'),('i440','i441'),('i443','i444'),('i448','i449'),('i452','i453')) v(a, b)
on conflict (qid) do update set other = excluded.other;

-- ============================================================
-- Version 6 : voix réaliste pour les histoires guidées.
-- Les fichiers audio sont gardés dans le stockage « voices ».
-- ============================================================
insert into storage.buckets (id, name, public) values ('voices', 'voices', true) on conflict (id) do nothing;

create table if not exists voice_usage (
  couple_id uuid not null references couples(id) on delete cascade,
  month date not null,
  chars int not null default 0,
  primary key (couple_id, month)
);
alter table voice_usage enable row level security;
revoke all on voice_usage from anon, authenticated;

-- Autorise la production d'une étape : session valide, et au plus 30 000 caractères par couple et par mois.
create or replace function voice_gate(p_token uuid, p_chars int)
returns boolean language plpgsql security definer set search_path = public as $$
declare me members; total int;
begin
  me := _member(p_token);
  if me.id is null or p_chars is null or p_chars < 1 or p_chars > 700 then return false; end if;
  insert into voice_usage (couple_id, month, chars) values (me.couple_id, date_trunc('month', now())::date, p_chars)
  on conflict (couple_id, month) do update set chars = voice_usage.chars + excluded.chars
  returning chars into total;
  return total <= 30000;
end $$;
revoke all on function voice_gate(uuid, int) from public, anon, authenticated;
grant execute on function voice_gate(uuid, int) to service_role;
grant all on voice_usage to service_role;

-- ============================================================
-- Version 7 : jeu de cartes (partie en cours et cartes secrètes).
-- ============================================================
create table if not exists game_state (
  couple_id uuid primary key references couples(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists game_cards (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples(id) on delete cascade,
  author_id uuid not null references members(id) on delete cascade,
  level smallint not null check (level between 1 and 4),
  text text not null,
  created_at timestamptz not null default now()
);
alter table game_state enable row level security;
alter table game_cards enable row level security;
revoke all on game_state, game_cards from anon, authenticated;

-- Partie en cours, mon rôle, et les cartes ajoutées par le couple (« mine » : écrite par moi).
create or replace function game_get(p_token uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  return json_build_object(
    'role', me.role,
    'state', coalesce((select state from game_state where couple_id = me.couple_id), '{}'::jsonb),
    'cards', coalesce((select json_agg(json_build_object('id', c.id, 'level', c.level, 'text', c.text, 'mine', c.author_id = me.id) order by c.created_at)
                       from game_cards c where c.couple_id = me.couple_id), '[]'::json));
end $$;

create or replace function game_set(p_token uuid, p_state jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if p_state is null or octet_length(p_state::text) > 20000 then raise exception 'Partie invalide'; end if;
  insert into game_state (couple_id, state, updated_at) values (me.couple_id, p_state, now())
  on conflict (couple_id) do update set state = excluded.state, updated_at = now();
end $$;

create or replace function game_card_add(p_token uuid, p_level int, p_text text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me members; new_id uuid;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  if coalesce(trim(p_text), '') = '' then raise exception 'Carte vide'; end if;
  if p_level not between 1 and 4 then raise exception 'Niveau inconnu'; end if;
  if (select count(*) from game_cards where author_id = me.id) >= 60 then raise exception 'Limite de cartes atteinte'; end if;
  insert into game_cards (couple_id, author_id, level, text) values (me.couple_id, me.id, p_level, left(trim(p_text), 240)) returning id into new_id;
  return new_id;
end $$;

create or replace function game_card_del(p_token uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me members;
begin
  me := _member(p_token);
  if me.id is null then raise exception 'Session inconnue'; end if;
  delete from game_cards where id = p_id and author_id = me.id;
end $$;

grant execute on function game_get(uuid), game_set(uuid, jsonb), game_card_add(uuid, int, text), game_card_del(uuid, uuid) to anon, authenticated;
