-- UniPower 2.0 — المرحلة 1 — محرك الصلاحيات وسياسات RLS
-- كل قراءة مقيدة بالعضوية والصلاحية على الخادم؛ لا كتابة مباشرة على الجداول (فقط عبر دوال RPC تتحقق من الصلاحيات).

grant usage on schema private to authenticated;

-- ---------- أدوات داخلية ----------
create or replace function private.role_perms(p_role text) returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when p_role = 'OWNER' then (select coalesce(array_agg(key order by key), '{}') from public.permissions)
    else (select coalesce(array_agg(perm order by perm), '{}') from public.role_permissions where role = p_role)
  end;
$$;

create or replace function private.member_perms(p_member uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare v_role text; v_status public.member_status; r text[];
begin
  select role, status into v_role, v_status from public.organization_members where id = p_member;
  if v_role is null or v_status <> 'active' then return '{}'; end if;
  if v_role = 'OWNER' then return private.role_perms('OWNER'); end if;
  select coalesce(array_agg(distinct x order by x), '{}') into r from (
    select unnest(private.role_perms(v_role)) as x
    union select perm from public.member_permissions where member_id = p_member and granted
  ) s where x not in (select perm from public.member_permissions where member_id = p_member and not granted);
  return r;
end $$;

create or replace function private.my_member(p_org uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.organization_members where org_id = p_org and user_id = auth.uid() and status = 'active';
$$;

create or replace function private.has_perm(p_org uuid, p_perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_perm = any(private.member_perms(private.my_member(p_org)));
$$;

create or replace function private.is_active_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select private.my_member(p_org) is not null;
$$;

create or replace function private.member_rank(p_member uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select r.rank from public.organization_members m join public.roles r on r.key = m.role where m.id = p_member), 0);
$$;

-- صلاحيات المستخدم داخل مشروع محدد: (صلاحيات عامة ∪ منح المشروع) − سحب المشروع، بشرط الوصول للمشروع
create or replace function private.project_perms(p_project uuid, p_user uuid default null) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare v_org uuid; v_uid uuid := coalesce(p_user, auth.uid()); v_member uuid; base text[]; r text[];
begin
  select org_id into v_org from public.projects where id = p_project;
  if v_org is null then return '{}'; end if;
  select id into v_member from public.organization_members where org_id = v_org and user_id = v_uid and status = 'active';
  if v_member is null then return '{}'; end if;
  base := private.member_perms(v_member);
  if (select role from public.organization_members where id = v_member) = 'OWNER' then return base; end if;
  if not ('projects.view_all' = any(base)) and not exists (select 1 from public.project_members where project_id = p_project and user_id = v_uid) then
    return '{}';
  end if;
  select coalesce(array_agg(distinct x order by x), '{}') into r from (
    select unnest(base) as x
    union select perm from public.project_permissions where project_id = p_project and user_id = v_uid and granted
  ) s where x not in (select perm from public.project_permissions where project_id = p_project and user_id = v_uid and not granted);
  if not ('projects.view' = any(r)) then return '{}'; end if;
  return r;
end $$;

create or replace function private.can_project(p_project uuid, p_perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_perm = any(private.project_perms(p_project));
$$;

-- إعادة تحقق حديثة بكلمة السر (للعمليات الحساسة): من ادعاء amr في رمز الدخول
create or replace function private.recent_auth(p_minutes int default 10) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare a jsonb; t bigint;
begin
  a := coalesce(auth.jwt() -> 'amr', '[]'::jsonb);
  select max((e->>'timestamp')::bigint) into t from jsonb_array_elements(a) e where e->>'method' in ('password','otp','totp','recovery');
  return t is not null and t >= extract(epoch from now())::bigint - p_minutes * 60;
end $$;

create or replace function private.req_device() returns text
language sql stable as $$
  select left(coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-device-name',
                       nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info', ''), 120);
$$;

create or replace function private.audit(p_org uuid, p_action text, p_entity_type text, p_entity_id text,
  p_project uuid default null, p_old jsonb default null, p_new jsonb default null, p_result text default 'success') returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs(org_id, actor_id, actor_name, action, entity_type, entity_id, project_id, old_value, new_value, device, result)
  values (p_org, auth.uid(), (select nullif(full_name,'') from public.profiles where id = auth.uid()), p_action, p_entity_type, p_entity_id, p_project,
          p_old, p_new, private.req_device(), p_result);
end $$;

create or replace function private.notify(p_org uuid, p_user uuid, p_kind text, p_title text, p_body text, p_data jsonb default '{}') returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  if coalesce((select (prefs -> 'mute') ? p_kind from public.user_preferences where user_id = p_user), false) then return; end if;
  insert into public.notifications(org_id, user_id, kind, title, body, data) values (p_org, p_user, p_kind, p_title, p_body, coalesce(p_data,'{}'));
end $$;

create or replace function private.notify_perm(p_org uuid, p_perm text, p_kind text, p_title text, p_body text, p_data jsonb default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  for m in select id, user_id from public.organization_members where org_id = p_org and status = 'active' loop
    if p_perm = any(private.member_perms(m.id)) then perform private.notify(p_org, m.user_id, p_kind, p_title, p_body, p_data); end if;
  end loop;
end $$;

-- إنهاء كل جلسات مستخدم (حذف جلساته يُبطل رموز التجديد؛ والوصول للبيانات يُمنع فوراً عبر RLS لأن العضوية لم تعد نشطة)
create or replace function private.revoke_sessions(p_user uuid) returns int
language plpgsql security definer set search_path = public, auth as $$
declare n int;
begin
  delete from auth.sessions where user_id = p_user;
  get diagnostics n = row_count;
  update public.devices set revoked_at = now() where user_id = p_user and revoked_at is null;
  return n;
end $$;

revoke all on all functions in schema private from public, anon;
grant execute on function private.has_perm(uuid,text), private.is_active_member(uuid), private.can_project(uuid,text),
  private.my_member(uuid), private.member_perms(uuid), private.project_perms(uuid,uuid), private.role_perms(text) to authenticated;

-- ---------- إنشاء ملف شخصي لكل مستخدم جديد ----------
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, phone, job_title)
  values (new.id,
          left(coalesce(new.raw_user_meta_data->>'full_name',''),120),
          left(coalesce(new.raw_user_meta_data->>'phone',''),40),
          left(coalesce(new.raw_user_meta_data->>'job_title',''),80))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created_unipower on auth.users;
create trigger on_auth_user_created_unipower after insert on auth.users for each row execute function private.handle_new_user();

-- ---------- RLS ----------
alter table public.roles                enable row level security;
alter table public.permissions          enable row level security;
alter table public.role_permissions     enable row level security;
alter table public.organizations        enable row level security;
alter table public.profiles             enable row level security;
alter table public.organization_members enable row level security;
alter table public.member_permissions   enable row level security;
alter table public.join_requests        enable row level security;
alter table public.invitations          enable row level security;
alter table public.projects             enable row level security;
alter table public.project_members      enable row level security;
alter table public.project_permissions  enable row level security;
alter table public.audit_logs           enable row level security;
alter table public.notifications        enable row level security;
alter table public.devices              enable row level security;
alter table public.user_preferences     enable row level security;

do $$ declare t text; p record; begin
  for t in select unnest(array['roles','permissions','role_permissions','organizations','profiles','organization_members','member_permissions','join_requests',
                              'invitations','projects','project_members','project_permissions','audit_logs','notifications','devices','user_preferences']) loop
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t);
    end loop;
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy read_roles on public.roles for select to authenticated using (true);
create policy read_perms on public.permissions for select to authenticated using (true);
create policy read_role_perms on public.role_permissions for select to authenticated using (true);
create policy read_orgs on public.organizations for select to authenticated using (private.is_active_member(id));
create policy read_profiles on public.profiles for select to authenticated using (
  id = auth.uid() or exists (select 1 from public.organization_members m where m.user_id = profiles.id and private.has_perm(m.org_id, 'users.view')));
create policy read_members on public.organization_members for select to authenticated using (user_id = auth.uid() or private.has_perm(org_id, 'users.view'));
create policy read_member_perms on public.member_permissions for select to authenticated using (
  exists (select 1 from public.organization_members m where m.id = member_id and (m.user_id = auth.uid() or private.has_perm(m.org_id, 'users.view'))));
create policy read_join_requests on public.join_requests for select to authenticated using (user_id = auth.uid() or private.has_perm(org_id, 'users.approve') or private.has_perm(org_id, 'users.view'));
-- الدعوات تُقرأ عبر دالة فقط (لا يُكشف token_hash)
create policy read_projects on public.projects for select to authenticated using (private.can_project(id, 'projects.view'));
create policy read_project_members on public.project_members for select to authenticated using (
  user_id = auth.uid() or private.can_project(project_id, 'projects.view') or exists (select 1 from public.projects p where p.id = project_id and private.has_perm(p.org_id,'users.view')));
create policy read_project_perms on public.project_permissions for select to authenticated using (
  user_id = auth.uid() or exists (select 1 from public.projects p where p.id = project_id and private.has_perm(p.org_id,'users.view')));
create policy read_audit on public.audit_logs for select to authenticated using (private.has_perm(org_id, 'audit.view'));
create policy read_notifications on public.notifications for select to authenticated using (user_id = auth.uid());
create policy read_devices on public.devices for select to authenticated using (
  user_id = auth.uid() or exists (select 1 from public.organization_members m where m.user_id = devices.user_id and private.has_perm(m.org_id, 'users.view')));
create policy read_prefs on public.user_preferences for select to authenticated using (user_id = auth.uid());

-- ---------- منع التلاعب بسجل النشاطات حتى من دوال غير مقصودة ----------
create or replace function private.audit_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit log is append-only' using errcode = '42501'; end $$;
drop trigger if exists audit_logs_no_update on public.audit_logs;
create trigger audit_logs_no_update before update or delete on public.audit_logs for each row execute function private.audit_immutable();
