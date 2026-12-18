-- UniPower 2.x — كل الترحيلات بالترتيب (لإعداد جديد). آمن لإعادة التشغيل.

-- ===================== migrations/20261217120000_v2_core_schema.sql =====================
-- UniPower 2.0 — المرحلة 1 — الهيكل الأساسي
-- الشركات، الملفات الشخصية، العضويات، طلبات الانضمام، الدعوات، الأدوار والصلاحيات، المشاريع (أساس)، السجل، الإشعارات، الأجهزة
-- آمن للتشغيل أكثر من مرة.

create schema if not exists private;          -- دوال داخلية غير معروضة عبر الـ API
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ========== الأدوار والصلاحيات ==========
create table if not exists public.roles (
  key      text primary key check (key ~ '^[A-Z_]{3,20}$'),
  name_ar  text not null,
  rank     int  not null unique check (rank between 1 and 100)
);
create table if not exists public.permissions (
  key      text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  grp      text not null,
  name_ar  text not null,
  sort     int  not null default 0
);
create table if not exists public.role_permissions (
  role  text not null references public.roles(key) on delete cascade,
  perm  text not null references public.permissions(key) on delete cascade,
  primary key (role, perm)
);

-- ========== الشركات ==========
create table if not exists public.organizations (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(name) between 2 and 120),
  join_code      text not null unique check (join_code ~ '^[A-Z0-9]{6,12}$'),
  offline_hours  int  not null default 24 check (offline_hours between 1 and 720),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ========== الملف الشخصي (منفصل عن العضوية) ==========
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '' check (length(full_name) <= 120),
  phone       text not null default '' check (length(phone) <= 40),
  job_title   text not null default '' check (length(job_title) <= 80),
  avatar      text check (avatar is null or (avatar like 'data:image/%' and length(avatar) <= 120000)),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ========== العضوية داخل الشركة ==========
do $$ begin
  create type public.member_status as enum ('pending','active','rejected','suspended','disabled','archived');
exception when duplicate_object then null; end $$;

create table if not exists public.organization_members (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  role           text references public.roles(key),
  status         public.member_status not null default 'pending',
  status_reason  text check (length(status_reason) <= 500),   -- سبب الرفض/التعليق الظاهر للمستخدم
  approved_by    uuid references auth.users(id),
  approved_at    timestamptz,
  joined_at      timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (org_id, user_id),
  check (status <> 'active' or role is not null)
);
create index if not exists organization_members_user on public.organization_members(user_id);

-- صلاحيات مخصّصة لكل عضو: granted=true منح إضافي، false سحب من صلاحيات الدور
create table if not exists public.member_permissions (
  member_id   uuid not null references public.organization_members(id) on delete cascade,
  perm        text not null references public.permissions(key) on delete cascade,
  granted     boolean not null,
  granted_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  primary key (member_id, perm)
);

-- ========== طلبات الانضمام ==========
create table if not exists public.join_requests (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  full_name       text not null default '',
  phone           text not null default '',
  job_title       text not null default '',
  note            text not null default '' check (length(note) <= 1000),
  invitation_id   uuid,
  status          text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reason          text check (length(reason) <= 500),
  reviewed_by     uuid references auth.users(id),
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now()
);
create unique index if not exists join_requests_one_pending on public.join_requests(org_id, user_id) where status = 'pending';

-- ========== الدعوات ==========
create table if not exists public.invitations (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  email         text not null check (email = lower(email) and email like '%@%'),
  role          text not null references public.roles(key),
  grants        text[] not null default '{}',
  project_ids   uuid[] not null default '{}',
  preapproved   boolean not null default false,
  token_hash    text not null unique,
  expires_at    timestamptz not null,
  created_by    uuid not null references auth.users(id),
  created_at    timestamptz not null default now(),
  used_at       timestamptz,
  used_by       uuid references auth.users(id),
  revoked_at    timestamptz
);
do $$ begin
  alter table public.join_requests add constraint join_requests_invitation_fk foreign key (invitation_id) references public.invitations(id) on delete set null;
exception when duplicate_object then null; end $$;

-- ========== المشاريع (أساس المرحلة 1؛ تفاصيلها في المرحلة 2) ==========
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  legacy_id   text,
  name        text not null check (length(name) between 1 and 200),
  status      text not null default 'draft' check (status in ('draft','quotation','awaiting_approval','designing','in_progress','completed','settled','archived','cancelled')),
  version     int  not null default 1,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id),
  unique (org_id, legacy_id)
);
create index if not exists projects_org on public.projects(org_id);

create table if not exists public.project_members (
  project_id    uuid not null references public.projects(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  project_role  text not null default 'member' check (project_role in ('manager','engineer','accountant','technician','viewer','member')),
  added_by      uuid references auth.users(id),
  added_at      timestamptz not null default now(),
  primary key (project_id, user_id)
);
create table if not exists public.project_permissions (
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  perm        text not null references public.permissions(key) on delete cascade,
  granted     boolean not null,
  primary key (project_id, user_id, perm)
);

-- ========== سجل النشاطات (يُكتب من الخادم فقط) ==========
create table if not exists public.audit_logs (
  id           bigserial primary key,
  org_id       uuid references public.organizations(id) on delete cascade,
  actor_id     uuid,
  actor_name   text,
  action       text not null,
  entity_type  text,
  entity_id    text,
  project_id   uuid,
  old_value    jsonb,
  new_value    jsonb,
  device       text,
  result       text not null default 'success',
  created_at   timestamptz not null default now()
);
create index if not exists audit_logs_org_time on public.audit_logs(org_id, created_at desc);

-- ========== الإشعارات ==========
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid references public.organizations(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null,
  title       text not null,
  body        text not null default '',
  data        jsonb not null default '{}',
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications(user_id, created_at desc);

-- ========== الأجهزة ==========
create table if not exists public.devices (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  device_key    text not null check (length(device_key) between 8 and 80),
  name          text not null default '' check (length(name) <= 120),
  platform      text not null default '' check (length(platform) <= 40),
  app_version   text not null default '' check (length(app_version) <= 40),
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  revoked_at    timestamptz,
  unique (user_id, device_key)
);

-- ========== تفضيلات المستخدم ==========
create table if not exists public.user_preferences (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  prefs       jsonb not null default '{}',
  updated_at  timestamptz not null default now()
);

-- ========== البيانات الأساسية: الأدوار والصلاحيات ==========
insert into public.roles(key,name_ar,rank) values
 ('OWNER','مالك',100),('ADMIN','مسؤول',80),('MANAGER','مدير مشاريع',60),('ACCOUNTANT','محاسب',50),
 ('ENGINEER','مهندس',40),('TECHNICIAN','فني',30),('VIEWER','مشاهد',10)
on conflict (key) do update set name_ar = excluded.name_ar, rank = excluded.rank;

insert into public.permissions(key,grp,name_ar,sort) values
 ('projects.view','المشاريع','مشاهدة المشاريع المكلّف بها',101),('projects.view_all','المشاريع','مشاهدة كل المشاريع',102),
 ('projects.create','المشاريع','إنشاء مشروع',103),('projects.edit','المشاريع','تعديل مشروع',104),('projects.delete','المشاريع','حذف مشروع',105),
 ('projects.assign','المشاريع','تعيين الموظفين للمشاريع',106),('projects.archive','المشاريع','أرشفة مشروع',107),
 ('projects.export','المشاريع','تصدير مشروع',108),('projects.import','المشاريع','استيراد مشروع',109),
 ('invoices.view','الفواتير','مشاهدة الفواتير',201),('invoices.create','الفواتير','إنشاء فاتورة',202),('invoices.edit','الفواتير','تعديل فاتورة',203),
 ('invoices.delete','الفواتير','حذف فاتورة',204),('invoices.print','الفواتير','طباعة',205),('invoices.export','الفواتير','تصدير',206),('invoices.approve','الفواتير','اعتماد فاتورة',207),
 ('finance.view','الحسابات','مشاهدة الحسابات',301),('finance.view_costs','الحسابات','مشاهدة التكاليف',302),('finance.view_profit','الحسابات','مشاهدة الأرباح',303),
 ('finance.add_payment','الحسابات','إضافة دفعة',304),('finance.edit_payment','الحسابات','تعديل دفعة',305),('finance.delete_payment','الحسابات','حذف دفعة',306),
 ('finance.add_expense','الحسابات','إضافة مصروف',307),('finance.edit_expense','الحسابات','تعديل مصروف',308),('finance.delete_expense','الحسابات','حذف مصروف',309),
 ('finance.settle','الحسابات','تصفية مشروع',310),('finance.reopen_settlement','الحسابات','إلغاء تصفية',311),('finance.manage_shares','الحسابات','إدارة نسب الأرباح',312),('finance.export','الحسابات','تصدير مالي',313),
 ('solar.view','التصميم الهندسي','مشاهدة التصاميم',401),('solar.create','التصميم الهندسي','إنشاء تصميم',402),('solar.edit','التصميم الهندسي','تعديل تصميم',403),
 ('solar.delete','التصميم الهندسي','حذف تصميم',404),('solar.analyze','التصميم الهندسي','التحليل الإنشائي',405),('solar.export','التصميم الهندسي','تصدير المخططات',406),('solar.manage_settings','التصميم الهندسي','إعدادات وقوائم المصمم',407),
 ('users.view','الموظفون','مشاهدة الموظفين',501),('users.invite','الموظفون','دعوة موظف',502),('users.approve','الموظفون','الموافقة على الطلبات',503),('users.reject','الموظفون','رفض الطلبات',504),
 ('users.suspend','الموظفون','تعليق/إعادة تفعيل',505),('users.manage_roles','الموظفون','تغيير الأدوار',506),('users.manage_permissions','الموظفون','تخصيص الصلاحيات',507),
 ('settings.manage','النظام','إدارة الإعدادات',601),('backup.create','النظام','إنشاء نسخة احتياطية',602),('backup.restore','النظام','استرجاع نسخة',603),
 ('audit.view','النظام','مشاهدة سجل النشاطات',604),('organization.manage','النظام','إدارة الشركة',605)
on conflict (key) do update set grp = excluded.grp, name_ar = excluded.name_ar, sort = excluded.sort;

-- الصلاحيات الافتراضية للأدوار (المالك يملك كل شيء تلقائياً ولا يحتاج صفوفاً هنا)
insert into public.role_permissions(role,perm)
select r, p from (values
 ('ADMIN', array['projects.view','projects.view_all','projects.create','projects.edit','projects.delete','projects.assign','projects.archive','projects.export','projects.import',
   'invoices.view','invoices.create','invoices.edit','invoices.delete','invoices.print','invoices.export','invoices.approve',
   'finance.view','finance.view_costs','finance.view_profit','finance.add_payment','finance.edit_payment','finance.add_expense','finance.edit_expense','finance.export',
   'solar.view','solar.create','solar.edit','solar.delete','solar.analyze','solar.export','solar.manage_settings',
   'users.view','users.invite','users.approve','users.reject','users.suspend','users.manage_roles','users.manage_permissions',
   'settings.manage','backup.create','audit.view']),
 ('MANAGER', array['projects.view','projects.view_all','projects.create','projects.edit','projects.assign','projects.archive','projects.export',
   'invoices.view','invoices.print','solar.view','users.view']),
 ('ACCOUNTANT', array['projects.view','projects.view_all','invoices.view','invoices.create','invoices.edit','invoices.print','invoices.export',
   'finance.view','finance.view_costs','finance.view_profit','finance.add_payment','finance.edit_payment','finance.add_expense','finance.edit_expense','finance.export']),
 ('ENGINEER', array['projects.view','projects.edit','solar.view','solar.create','solar.edit','solar.analyze','solar.export']),
 ('TECHNICIAN', array['projects.view','solar.view']),
 ('VIEWER', array['projects.view','solar.view'])
) as d(r, ps), unnest(ps) as p
on conflict do nothing;

-- ===================== migrations/20261217120100_v2_security.sql =====================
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

-- ===================== migrations/20261217120200_v2_rpc.sql =====================
-- UniPower 2.0 — المرحلة 1 — دوال الخادم (RPC)
-- كل دالة تتحقق بنفسها من الهوية والعضوية والصلاحية، وتسجّل في سجل النشاطات.

-- ---------- أدوات ----------
create or replace function private.err(p_code text, p_msg text) returns void language plpgsql as $$
begin raise exception '%', p_msg using errcode = 'P0001', hint = p_code; end $$;

create or replace function private.need(p_org uuid, p_perm text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare m uuid;
begin
  m := private.my_member(p_org);
  if auth.uid() is null or m is null then perform private.err('not_member','لست عضواً نشطاً في هذه الشركة'); end if;
  if p_perm is not null and not (p_perm = any(private.member_perms(m))) then perform private.err('forbidden','لا تملك الصلاحية: '||p_perm); end if;
  return m;
end $$;

-- الصلاحيات المطلوب منحها يجب أن تكون ضمن صلاحيات المانح، والدور أقل من رتبته
create or replace function private.check_grantable(p_actor uuid, p_role text, p_grants text[]) returns void
language plpgsql stable security definer set search_path = public as $$
declare mine text[] := private.member_perms(p_actor); bad text[]; rr int;
begin
  select rank into rr from public.roles where key = p_role;
  if rr is null then perform private.err('bad_role','دور غير معروف'); end if;
  if p_role = 'OWNER' then perform private.err('owner_role','لا يمكن منح دور المالك من هنا'); end if;
  if rr >= private.member_rank(p_actor) then perform private.err('rank','لا يمكنك منح دور مساوٍ لدورك أو أعلى منه'); end if;
  select array_agg(x) into bad from unnest(coalesce(p_grants,'{}')) x where not (x = any(mine)) or not exists (select 1 from public.permissions where key = x);
  if bad is not null then perform private.err('grant_exceeds','لا يمكنك منح صلاحيات لا تملكها: '||array_to_string(bad,', ')); end if;
  if not (array_length(private.role_perms(p_role),1) is null or private.role_perms(p_role) <@ mine) then
    perform private.err('grant_exceeds','صلاحيات هذا الدور تتجاوز صلاحياتك');
  end if;
end $$;

create or replace function private.check_manage(p_actor uuid, p_target uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_target is null then perform private.err('not_found','العضو غير موجود'); end if;
  if p_actor = p_target then perform private.err('self','لا يمكنك تعديل عضويتك أو صلاحياتك بنفسك'); end if;
  if (select role from public.organization_members where id = p_target) = 'OWNER' then perform private.err('owner_protected','لا يمكن تعديل المالك من هنا'); end if;
  if private.member_rank(p_target) >= private.member_rank(p_actor) then perform private.err('rank','لا يمكنك إدارة عضو بدور مساوٍ لدورك أو أعلى'); end if;
end $$;

create or replace function private.set_member_overrides(p_member uuid, p_grants text[], p_revokes text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.member_permissions where member_id = p_member;
  insert into public.member_permissions(member_id, perm, granted, granted_by)
    select p_member, x, true, auth.uid() from (select distinct unnest(coalesce(p_grants,'{}')) x) s
    where exists (select 1 from public.permissions where key = x)
  on conflict do nothing;
  insert into public.member_permissions(member_id, perm, granted, granted_by)
    select p_member, x, false, auth.uid() from (select distinct unnest(coalesce(p_revokes,'{}')) x) s
    where exists (select 1 from public.permissions where key = x)
  on conflict (member_id, perm) do update set granted = false;
end $$;

create or replace function private.member_json(p_member uuid) returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select jsonb_build_object(
    'member_id', m.id, 'org_id', m.org_id, 'user_id', m.user_id, 'role', m.role, 'role_name', r.name_ar, 'rank', coalesce(r.rank,0),
    'status', m.status, 'status_reason', m.status_reason, 'joined_at', m.joined_at, 'approved_at', m.approved_at,
    'approved_by_name', (select nullif(full_name,'') from public.profiles where id = m.approved_by),
    'full_name', p.full_name, 'phone', p.phone, 'job_title', p.job_title, 'avatar', p.avatar,
    'email', u.email, 'email_confirmed', u.email_confirmed_at is not null, 'last_sign_in_at', u.last_sign_in_at,
    'perms', to_jsonb(private.member_perms(m.id)),
    'grants', coalesce((select jsonb_agg(perm) from public.member_permissions where member_id = m.id and granted),'[]'),
    'revokes', coalesce((select jsonb_agg(perm) from public.member_permissions where member_id = m.id and not granted),'[]'),
    'projects', coalesce((select jsonb_agg(jsonb_build_object('id',pr.id,'name',pr.name,'role',pm.project_role) order by pr.name)
                          from public.project_members pm join public.projects pr on pr.id = pm.project_id where pm.user_id = m.user_id and pr.org_id = m.org_id),'[]'),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'platform',d.platform,'app_version',d.app_version,'last_seen_at',d.last_seen_at,'revoked',d.revoked_at is not null) order by d.last_seen_at desc)
                          from public.devices d where d.user_id = m.user_id),'[]'))
  from public.organization_members m join public.profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
  left join public.roles r on r.key = m.role where m.id = p_member;
$$;

-- ---------- سياق المستخدم الحالي (يُستدعى بعد الدخول وعند كل تحقق) ----------
create or replace function public.my_context() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare u record;
begin
  if auth.uid() is null then perform private.err('no_auth','يلزم تسجيل الدخول'); end if;
  select id, email, email_confirmed_at, last_sign_in_at into u from auth.users where id = auth.uid();
  return jsonb_build_object(
    'server_time', now(),
    'user', jsonb_build_object('id', u.id, 'email', u.email, 'email_confirmed', u.email_confirmed_at is not null, 'last_sign_in_at', u.last_sign_in_at),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = u.id),
    'memberships', coalesce((select jsonb_agg(private.member_json(m.id) || jsonb_build_object(
          'org_name', o.name, 'offline_hours', o.offline_hours,
          'join_code', case when 'users.invite' = any(private.member_perms(m.id)) then o.join_code end,
          'request', (select jsonb_build_object('id', j.id, 'status', j.status, 'created_at', j.created_at, 'reason', j.reason,
                        'full_name', j.full_name, 'phone', j.phone, 'job_title', j.job_title, 'note', j.note)
                      from public.join_requests j where j.org_id = m.org_id and j.user_id = m.user_id order by j.created_at desc limit 1))
        order by m.joined_at) from public.organization_members m join public.organizations o on o.id = m.org_id where m.user_id = u.id), '[]'),
    'roles', (select jsonb_agg(jsonb_build_object('key',key,'name',name_ar,'rank',rank) order by rank desc) from public.roles),
    'permissions', (select jsonb_agg(jsonb_build_object('key',key,'grp',grp,'name',name_ar) order by sort) from public.permissions),
    'role_permissions', (select jsonb_object_agg(r.key, to_jsonb(private.role_perms(r.key))) from public.roles r));
end $$;

create or replace function public.update_my_profile(p_full_name text, p_phone text, p_job_title text, p_avatar text default null, p_clear_avatar boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then perform private.err('no_auth','يلزم تسجيل الدخول'); end if;
  if length(trim(coalesce(p_full_name,''))) < 2 then perform private.err('name','الاسم الكامل مطلوب'); end if;
  update public.profiles set full_name = left(trim(p_full_name),120), phone = left(trim(coalesce(p_phone,'')),40), job_title = left(trim(coalesce(p_job_title,'')),80),
    avatar = case when p_clear_avatar then null when p_avatar is not null then p_avatar else avatar end, updated_at = now()
  where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- ---------- الانضمام بطلب (برمز الشركة) ----------
create or replace function public.submit_join_request(p_join_code text, p_full_name text, p_phone text, p_job_title text, p_note text) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare v_org uuid; v_name text; m record; jr uuid;
begin
  if auth.uid() is null then perform private.err('no_auth','يلزم تسجيل الدخول'); end if;
  if (select email_confirmed_at from auth.users where id = auth.uid()) is null then perform private.err('email_unconfirmed','يجب تأكيد البريد الإلكتروني أولاً'); end if;
  select id, name into v_org, v_name from public.organizations where join_code = upper(trim(coalesce(p_join_code,'')));
  if v_org is null then perform private.err('bad_code','رمز الشركة غير صحيح'); end if;
  if length(trim(coalesce(p_full_name,''))) < 2 then perform private.err('name','الاسم الكامل مطلوب'); end if;
  select * into m from public.organization_members where org_id = v_org and user_id = auth.uid();
  if found and m.status in ('active','suspended','disabled','archived') then perform private.err('member_exists','لديك عضوية في هذه الشركة بحالة: '||m.status); end if;
  update public.profiles set full_name = left(trim(p_full_name),120), phone = left(trim(coalesce(p_phone,'')),40), job_title = left(trim(coalesce(p_job_title,'')),80), updated_at = now() where id = auth.uid();
  insert into public.organization_members(org_id, user_id, status) values (v_org, auth.uid(), 'pending')
  on conflict (org_id, user_id) do update set status = 'pending', status_reason = null, role = null, updated_at = now();
  update public.join_requests set status = 'cancelled' where org_id = v_org and user_id = auth.uid() and status = 'pending';
  insert into public.join_requests(org_id, user_id, full_name, phone, job_title, note)
    values (v_org, auth.uid(), left(trim(p_full_name),120), left(trim(coalesce(p_phone,'')),40), left(trim(coalesce(p_job_title,'')),80), left(coalesce(p_note,''),1000))
    returning id into jr;
  perform private.audit(v_org, 'join_request.submit', 'join_request', jr::text, null, null, jsonb_build_object('full_name',p_full_name,'job_title',p_job_title));
  perform private.notify_perm(v_org, 'users.approve', 'join_request', 'طلب انضمام جديد', trim(p_full_name)||' — '||coalesce(nullif(trim(p_job_title),''),'بدون مسمى'), jsonb_build_object('request_id', jr));
  return jsonb_build_object('ok', true, 'org_name', v_name, 'request_id', jr);
end $$;

create or replace function public.update_my_join_request(p_request uuid, p_full_name text, p_phone text, p_job_title text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare j record;
begin
  select * into j from public.join_requests where id = p_request and user_id = auth.uid();
  if not found or j.status <> 'pending' then perform private.err('not_pending','لا يوجد طلب معلّق قابل للتعديل'); end if;
  update public.join_requests set full_name = left(trim(p_full_name),120), phone = left(trim(coalesce(p_phone,'')),40), job_title = left(trim(coalesce(p_job_title,'')),80), note = left(coalesce(p_note,''),1000) where id = p_request;
  update public.profiles set full_name = left(trim(p_full_name),120), phone = left(trim(coalesce(p_phone,'')),40), job_title = left(trim(coalesce(p_job_title,'')),80), updated_at = now() where id = auth.uid();
  perform private.audit(j.org_id, 'join_request.update', 'join_request', p_request::text);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- الدعوات ----------
create or replace function public.create_invitation(p_org uuid, p_email text, p_role text, p_grants text[], p_projects uuid[], p_days int, p_preapproved boolean) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me uuid; tok text; inv uuid; exp timestamptz;
begin
  me := private.need(p_org, 'users.invite');
  if coalesce(p_preapproved,false) and not ('users.approve' = any(private.member_perms(me))) then perform private.err('forbidden','الموافقة المسبقة تحتاج صلاحية الموافقة على الطلبات'); end if;
  if coalesce(array_length(p_grants,1),0) > 0 and not ('users.manage_permissions' = any(private.member_perms(me))) then perform private.err('forbidden','تخصيص الصلاحيات يحتاج صلاحية users.manage_permissions'); end if;
  perform private.check_grantable(me, p_role, p_grants);
  if lower(trim(coalesce(p_email,''))) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform private.err('email','البريد الإلكتروني غير صالح'); end if;
  if exists (select 1 from public.projects where id = any(coalesce(p_projects,'{}')) and org_id <> p_org) then perform private.err('project','مشروع من شركة أخرى'); end if;
  tok := 'UPI-' || upper(encode(extensions.gen_random_bytes(12), 'hex'));
  exp := now() + make_interval(days => greatest(1, least(coalesce(p_days,7), 60)));
  insert into public.invitations(org_id, email, role, grants, project_ids, preapproved, token_hash, expires_at, created_by)
    values (p_org, lower(trim(p_email)), p_role, coalesce(p_grants,'{}'), coalesce(p_projects,'{}'), coalesce(p_preapproved,false),
            encode(extensions.digest(tok, 'sha256'), 'hex'), exp, auth.uid())
    returning id into inv;
  perform private.audit(p_org, 'invitation.create', 'invitation', inv::text, null, null,
    jsonb_build_object('email', lower(trim(p_email)), 'role', p_role, 'grants', p_grants, 'preapproved', p_preapproved, 'expires_at', exp));
  return jsonb_build_object('id', inv, 'token', tok, 'expires_at', exp);
end $$;

create or replace function public.list_invitations(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.need(p_org, 'users.invite');
  return coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'email',i.email,'role',i.role,'role_name',r.name_ar,'grants',i.grants,'projects',i.project_ids,
      'preapproved',i.preapproved,'expires_at',i.expires_at,'created_at',i.created_at,'created_by_name',(select full_name from public.profiles where id=i.created_by),
      'status', case when i.used_at is not null then 'used' when i.revoked_at is not null then 'revoked' when i.expires_at < now() then 'expired' else 'open' end)
    order by i.created_at desc) from public.invitations i join public.roles r on r.key = i.role where i.org_id = p_org), '[]');
end $$;

create or replace function public.revoke_invitation(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i record;
begin
  select * into i from public.invitations where id = p_id;
  if not found then perform private.err('not_found','الدعوة غير موجودة'); end if;
  perform private.need(i.org_id, 'users.invite');
  if i.used_at is not null then perform private.err('used','الدعوة مستخدمة ولا يمكن إلغاؤها'); end if;
  update public.invitations set revoked_at = now() where id = p_id and revoked_at is null;
  perform private.audit(i.org_id, 'invitation.revoke', 'invitation', p_id::text, null, null, jsonb_build_object('email', i.email));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.accept_invitation(p_token text, p_full_name text, p_phone text, p_job_title text, p_note text) returns jsonb
language plpgsql security definer set search_path = public, auth, extensions as $$
declare i record; uemail text; mid uuid; jr uuid; v_name text; inviter_rank int;
begin
  if auth.uid() is null then perform private.err('no_auth','يلزم تسجيل الدخول'); end if;
  select lower(email) into uemail from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if uemail is null then perform private.err('email_unconfirmed','يجب تأكيد البريد الإلكتروني أولاً'); end if;
  select * into i from public.invitations where token_hash = encode(extensions.digest(trim(coalesce(p_token,'')), 'sha256'), 'hex') for update;
  if not found or i.revoked_at is not null or i.used_at is not null or i.expires_at < now() then
    perform private.err('bad_invite','رمز الدعوة غير صالح أو منتهي أو مستخدم');
  end if;
  if i.email <> uemail then perform private.err('bad_invite','رمز الدعوة غير صالح أو منتهي أو مستخدم'); end if;
  if exists (select 1 from public.organization_members where org_id = i.org_id and user_id = auth.uid() and status in ('active','suspended','disabled','archived')) then
    perform private.err('member_exists','لديك عضوية في هذه الشركة');
  end if;
  update public.invitations set used_at = now(), used_by = auth.uid() where id = i.id;
  update public.profiles set full_name = left(trim(coalesce(p_full_name,'')),120), phone = left(trim(coalesce(p_phone,'')),40), job_title = left(trim(coalesce(p_job_title,'')),80), updated_at = now() where id = auth.uid();
  select name into v_name from public.organizations where id = i.org_id;
  -- الموافقة المسبقة صالحة فقط إذا كان منشئ الدعوة ما زال عضواً نشطاً يملك صلاحية الموافقة ودوره أعلى من الدور المقترح
  select r.rank into inviter_rank from public.organization_members m join public.roles r on r.key = m.role
   where m.org_id = i.org_id and m.user_id = i.created_by and m.status = 'active' and 'users.approve' = any(private.member_perms(m.id));
  if i.preapproved and inviter_rank is not null and inviter_rank > (select rank from public.roles where key = i.role) then
    insert into public.organization_members(org_id, user_id, role, status, approved_by, approved_at) values (i.org_id, auth.uid(), i.role, 'active', i.created_by, now())
    on conflict (org_id, user_id) do update set role = excluded.role, status = 'active', status_reason = null, approved_by = excluded.approved_by, approved_at = now(), updated_at = now()
    returning id into mid;
    perform private.set_member_overrides(mid, i.grants, '{}');
    insert into public.project_members(project_id, user_id, added_by) select unnest(i.project_ids), auth.uid(), i.created_by on conflict do nothing;
    insert into public.join_requests(org_id, user_id, full_name, phone, job_title, note, invitation_id, status, reviewed_by, reviewed_at)
      values (i.org_id, auth.uid(), coalesce(p_full_name,''), coalesce(p_phone,''), coalesce(p_job_title,''), coalesce(p_note,''), i.id, 'approved', i.created_by, now());
    perform private.audit(i.org_id, 'invitation.accept_preapproved', 'member', mid::text, null, null, jsonb_build_object('role', i.role, 'email', uemail));
    perform private.notify(i.org_id, i.created_by, 'invite_used', 'قُبلت دعوتك', coalesce(nullif(trim(p_full_name),''),uemail)||' انضم إلى الشركة', jsonb_build_object('member_id', mid));
    return jsonb_build_object('ok', true, 'status', 'active', 'org_name', v_name);
  end if;
  insert into public.organization_members(org_id, user_id, status) values (i.org_id, auth.uid(), 'pending')
  on conflict (org_id, user_id) do update set status = 'pending', role = null, status_reason = null, updated_at = now();
  update public.join_requests set status = 'cancelled' where org_id = i.org_id and user_id = auth.uid() and status = 'pending';
  insert into public.join_requests(org_id, user_id, full_name, phone, job_title, note, invitation_id)
    values (i.org_id, auth.uid(), coalesce(p_full_name,''), coalesce(p_phone,''), coalesce(p_job_title,''), coalesce(p_note,''), i.id) returning id into jr;
  perform private.audit(i.org_id, 'invitation.accept', 'join_request', jr::text, null, null, jsonb_build_object('email', uemail, 'proposed_role', i.role));
  perform private.notify_perm(i.org_id, 'users.approve', 'join_request', 'طلب انضمام بدعوة', coalesce(nullif(trim(p_full_name),''),uemail), jsonb_build_object('request_id', jr));
  return jsonb_build_object('ok', true, 'status', 'pending', 'org_name', v_name, 'request_id', jr);
end $$;

-- ---------- الإدارة: الطلبات ----------
create or replace function public.admin_list_requests(p_org uuid, p_status text default 'pending') returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not (private.has_perm(p_org,'users.approve') or private.has_perm(p_org,'users.view')) then perform private.need(p_org,'users.approve'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',j.id,'user_id',j.user_id,'full_name',j.full_name,'phone',j.phone,'job_title',j.job_title,'note',j.note,
      'email',u.email,'email_confirmed',u.email_confirmed_at is not null,'status',j.status,'reason',j.reason,'created_at',j.created_at,'reviewed_at',j.reviewed_at,
      'reviewed_by_name',(select full_name from public.profiles where id=j.reviewed_by),'avatar',p.avatar,
      'invitation', (select jsonb_build_object('role',i.role,'grants',i.grants,'projects',i.project_ids,'by',(select full_name from public.profiles where id=i.created_by)) from public.invitations i where i.id=j.invitation_id))
    order by j.created_at desc) from public.join_requests j join auth.users u on u.id = j.user_id left join public.profiles p on p.id = j.user_id
    where j.org_id = p_org and (p_status is null or p_status = 'all' or j.status = p_status)), '[]');
end $$;

create or replace function public.approve_join_request(p_request uuid, p_role text, p_grants text[], p_revokes text[], p_projects uuid[]) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare j record; me uuid; mid uuid;
begin
  select * into j from public.join_requests where id = p_request for update;
  if not found then perform private.err('not_found','الطلب غير موجود'); end if;
  me := private.need(j.org_id, 'users.approve');
  if j.status <> 'pending' then perform private.err('not_pending','الطلب ليس معلّقاً'); end if;
  if (select email_confirmed_at from auth.users where id = j.user_id) is null then perform private.err('email_unconfirmed','بريد المستخدم غير مؤكد'); end if;
  if (coalesce(array_length(p_grants,1),0) + coalesce(array_length(p_revokes,1),0)) > 0 and not ('users.manage_permissions' = any(private.member_perms(me))) then
    perform private.err('forbidden','تخصيص الصلاحيات يحتاج صلاحية users.manage_permissions');
  end if;
  perform private.check_grantable(me, p_role, p_grants);
  if exists (select 1 from public.projects where id = any(coalesce(p_projects,'{}')) and org_id <> j.org_id) then perform private.err('project','مشروع من شركة أخرى'); end if;
  if coalesce(array_length(p_projects,1),0) > 0 and not ('projects.assign' = any(private.member_perms(me))) then perform private.err('forbidden','تعيين المشاريع يحتاج صلاحية projects.assign'); end if;
  update public.organization_members set role = p_role, status = 'active', status_reason = null, approved_by = auth.uid(), approved_at = now(), updated_at = now()
   where org_id = j.org_id and user_id = j.user_id returning id into mid;
  if mid is null then
    insert into public.organization_members(org_id, user_id, role, status, approved_by, approved_at) values (j.org_id, j.user_id, p_role, 'active', auth.uid(), now()) returning id into mid;
  end if;
  perform private.set_member_overrides(mid, p_grants, p_revokes);
  insert into public.project_members(project_id, user_id, added_by) select unnest(coalesce(p_projects,'{}')), j.user_id, auth.uid() on conflict do nothing;
  update public.join_requests set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now() where id = p_request;
  perform private.audit(j.org_id, 'member.approve', 'member', mid::text, null, null, jsonb_build_object('name', j.full_name, 'role', p_role, 'grants', p_grants, 'revokes', p_revokes, 'projects', p_projects));
  perform private.notify(j.org_id, j.user_id, 'approved', 'تمت الموافقة على حسابك', 'يمكنك الآن استخدام البرنامج بصفة: '||(select name_ar from public.roles where key = p_role), '{}');
  return jsonb_build_object('ok', true, 'member_id', mid);
end $$;

create or replace function public.reject_join_request(p_request uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare j record;
begin
  select * into j from public.join_requests where id = p_request for update;
  if not found then perform private.err('not_found','الطلب غير موجود'); end if;
  perform private.need(j.org_id, 'users.reject');
  if j.status <> 'pending' then perform private.err('not_pending','الطلب ليس معلّقاً'); end if;
  update public.join_requests set status = 'rejected', reason = left(coalesce(p_reason,''),500), reviewed_by = auth.uid(), reviewed_at = now() where id = p_request;
  update public.organization_members set status = 'rejected', status_reason = left(coalesce(p_reason,''),500), role = null, updated_at = now()
   where org_id = j.org_id and user_id = j.user_id and status = 'pending';
  perform private.audit(j.org_id, 'member.reject', 'join_request', p_request::text, null, null, jsonb_build_object('name', j.full_name, 'reason', p_reason));
  perform private.notify(j.org_id, j.user_id, 'rejected', 'تم رفض طلب الانضمام', coalesce(nullif(p_reason,''),'بدون سبب محدد'), '{}');
  return jsonb_build_object('ok', true);
end $$;

-- ---------- الإدارة: الموظفون ----------
create or replace function public.admin_list_members(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.need(p_org, 'users.view');
  return coalesce((select jsonb_agg(private.member_json(m.id) order by r.rank desc nulls last, m.joined_at)
    from public.organization_members m left join public.roles r on r.key = m.role where m.org_id = p_org and m.status <> 'pending'), '[]');
end $$;

create or replace function public.set_member_access(p_member uuid, p_role text, p_grants text[], p_revokes text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; me uuid; old jsonb;
begin
  select * into t from public.organization_members where id = p_member;
  if not found then perform private.err('not_found','العضو غير موجود'); end if;
  me := private.need(t.org_id, null);
  perform private.check_manage(me, p_member);
  if p_role is distinct from t.role and not ('users.manage_roles' = any(private.member_perms(me))) then perform private.err('forbidden','تغيير الدور يحتاج صلاحية users.manage_roles'); end if;
  if not ('users.manage_permissions' = any(private.member_perms(me))) and (coalesce(array_length(p_grants,1),0) + coalesce(array_length(p_revokes,1),0)) > 0 then
    perform private.err('forbidden','تخصيص الصلاحيات يحتاج صلاحية users.manage_permissions');
  end if;
  perform private.check_grantable(me, p_role, p_grants);
  old := jsonb_build_object('role', t.role, 'perms', to_jsonb(private.member_perms(p_member)));
  update public.organization_members set role = p_role, updated_at = now() where id = p_member;
  perform private.set_member_overrides(p_member, p_grants, p_revokes);
  perform private.audit(t.org_id, 'member.access_change', 'member', p_member::text, null, old,
    jsonb_build_object('role', p_role, 'perms', to_jsonb(private.member_perms(p_member))));
  perform private.notify(t.org_id, t.user_id, 'access_changed', 'تم تعديل صلاحياتك', 'دورك: '||(select name_ar from public.roles where key = p_role), '{}');
  return jsonb_build_object('ok', true, 'perms', to_jsonb(private.member_perms(p_member)));
end $$;

create or replace function public.set_member_status(p_member uuid, p_status text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; me uuid; n int := 0;
begin
  select * into t from public.organization_members where id = p_member;
  if not found then perform private.err('not_found','العضو غير موجود'); end if;
  me := private.need(t.org_id, 'users.suspend');
  perform private.check_manage(me, p_member);
  if p_status not in ('active','suspended','disabled','archived') then perform private.err('bad_status','حالة غير صالحة'); end if;
  if p_status = 'active' and t.status not in ('suspended','disabled','archived') then perform private.err('bad_status','لا يمكن تفعيل هذه العضوية من هنا'); end if;
  if p_status = 'active' and t.role is null then perform private.err('bad_status','العضوية بدون دور'); end if;
  update public.organization_members set status = p_status::public.member_status, status_reason = nullif(left(coalesce(p_reason,''),500),''), updated_at = now() where id = p_member;
  if p_status <> 'active' then n := private.revoke_sessions(t.user_id); end if;
  perform private.audit(t.org_id, 'member.status', 'member', p_member::text, null, jsonb_build_object('status', t.status), jsonb_build_object('status', p_status, 'reason', p_reason, 'sessions_revoked', n));
  perform private.notify(t.org_id, t.user_id, 'status', case p_status when 'active' then 'أُعيد تفعيل عضويتك' when 'suspended' then 'تم تعليق عضويتك' when 'disabled' then 'تم تعطيل عضويتك' else 'تمت أرشفة عضويتك' end, coalesce(p_reason,''), '{}');
  return jsonb_build_object('ok', true, 'sessions_revoked', n);
end $$;

create or replace function public.revoke_member_sessions(p_member uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; me uuid; n int;
begin
  select * into t from public.organization_members where id = p_member;
  if not found then perform private.err('not_found','العضو غير موجود'); end if;
  me := private.need(t.org_id, 'users.suspend');
  perform private.check_manage(me, p_member);
  n := private.revoke_sessions(t.user_id);
  perform private.audit(t.org_id, 'member.sessions_revoke', 'member', p_member::text, null, null, jsonb_build_object('sessions', n));
  return jsonb_build_object('ok', true, 'sessions_revoked', n);
end $$;

-- إنهاء جلسة جهاز من أجهزتي (يُطبَّق على ذلك الجهاز عند اتصاله التالي)
create or replace function public.revoke_my_device(p_device uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update public.devices set revoked_at = now() where id = p_device and user_id = auth.uid();
  if not found then perform private.err('not_found','الجهاز غير موجود'); end if;
  perform private.audit((select org_id from public.organization_members where user_id = auth.uid() and status = 'active' limit 1), 'device.revoke', 'device', p_device::text);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_list_projects(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.need(p_org, 'users.view');
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'status',status) order by name) from public.projects where org_id = p_org and status <> 'archived'), '[]');
end $$;

create or replace function public.create_project_basic(p_org uuid, p_name text, p_legacy_id text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  perform private.need(p_org, 'projects.create');
  insert into public.projects(org_id, name, legacy_id, created_by, updated_by) values (p_org, left(trim(p_name),200), p_legacy_id, auth.uid(), auth.uid()) returning id into pid;
  insert into public.project_members(project_id, user_id, project_role, added_by) values (pid, auth.uid(), 'manager', auth.uid()) on conflict do nothing;
  perform private.audit(p_org, 'project.create', 'project', pid::text, pid, null, jsonb_build_object('name', p_name));
  perform private.notify_perm(p_org, 'projects.view_all', 'project_created', 'مشروع جديد', trim(p_name), jsonb_build_object('project_id', pid));
  return jsonb_build_object('ok', true, 'id', pid);
end $$;

create or replace function public.assign_member_projects(p_member uuid, p_projects uuid[], p_project_role text default 'member') returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; me uuid; added int; removed int;
begin
  select * into t from public.organization_members where id = p_member;
  if not found then perform private.err('not_found','العضو غير موجود'); end if;
  me := private.need(t.org_id, 'projects.assign');
  if me <> p_member then perform private.check_manage(me, p_member); end if;
  if exists (select 1 from unnest(coalesce(p_projects,'{}')) x where not exists (select 1 from public.projects where id = x and org_id = t.org_id)) then perform private.err('project','مشروع غير موجود في الشركة'); end if;
  delete from public.project_members where user_id = t.user_id and project_id in (select id from public.projects where org_id = t.org_id) and not (project_id = any(coalesce(p_projects,'{}')));
  get diagnostics removed = row_count;
  insert into public.project_members(project_id, user_id, project_role, added_by) select x, t.user_id, coalesce(p_project_role,'member'), auth.uid() from unnest(coalesce(p_projects,'{}')) x on conflict do nothing;
  get diagnostics added = row_count;
  perform private.audit(t.org_id, 'member.projects', 'member', p_member::text, null, null, jsonb_build_object('projects', p_projects));
  if added > 0 then perform private.notify(t.org_id, t.user_id, 'project_assigned', 'تم تعيينك لمشاريع', added||' مشروع جديد', jsonb_build_object('projects', p_projects)); end if;
  return jsonb_build_object('ok', true, 'added', added, 'removed', removed);
end $$;

create or replace function public.set_project_member_perms(p_project uuid, p_user uuid, p_grants text[], p_revokes text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_org uuid; me uuid; tm uuid; bad text[];
begin
  select org_id into v_org from public.projects where id = p_project;
  if v_org is null then perform private.err('not_found','المشروع غير موجود'); end if;
  me := private.need(v_org, 'projects.assign');
  select id into tm from public.organization_members where org_id = v_org and user_id = p_user;
  perform private.check_manage(me, tm);
  select array_agg(x) into bad from unnest(coalesce(p_grants,'{}')) x where not (x = any(private.member_perms(me)));
  if bad is not null then perform private.err('grant_exceeds','لا يمكنك منح صلاحيات لا تملكها: '||array_to_string(bad,', ')); end if;
  delete from public.project_permissions where project_id = p_project and user_id = p_user;
  insert into public.project_permissions(project_id, user_id, perm, granted) select p_project, p_user, x, true from (select distinct unnest(coalesce(p_grants,'{}')) x) s on conflict do nothing;
  insert into public.project_permissions(project_id, user_id, perm, granted) select p_project, p_user, x, false from (select distinct unnest(coalesce(p_revokes,'{}')) x) s
    on conflict (project_id, user_id, perm) do update set granted = false;
  perform private.audit(v_org, 'project.member_perms', 'project', p_project::text, p_project, null, jsonb_build_object('user', p_user, 'grants', p_grants, 'revokes', p_revokes));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- المالكون (تأكيد إضافي بإعادة إدخال كلمة السر خلال 10 دقائق) ----------
create or replace function public.add_owner(p_member uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; me uuid;
begin
  select * into t from public.organization_members where id = p_member;
  if not found then perform private.err('not_found','العضو غير موجود'); end if;
  me := private.need(t.org_id, null);
  if (select role from public.organization_members where id = me) <> 'OWNER' then perform private.err('forbidden','للمالك فقط'); end if;
  if not private.recent_auth(10) then perform private.err('reauth','أعد إدخال كلمة السر لتأكيد العملية'); end if;
  if t.status <> 'active' then perform private.err('bad_status','العضوية غير نشطة'); end if;
  update public.organization_members set role = 'OWNER', updated_at = now() where id = p_member;
  delete from public.member_permissions where member_id = p_member;
  perform private.audit(t.org_id, 'owner.add', 'member', p_member::text, null, jsonb_build_object('role', t.role), jsonb_build_object('role','OWNER'));
  perform private.notify(t.org_id, t.user_id, 'access_changed', 'أصبحت مالكاً للشركة', '', '{}');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.remove_owner(p_member uuid, p_new_role text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; me uuid;
begin
  select * into t from public.organization_members where id = p_member for update;
  if not found or t.role <> 'OWNER' then perform private.err('not_found','ليس مالكاً'); end if;
  me := private.need(t.org_id, null);
  if (select role from public.organization_members where id = me) <> 'OWNER' then perform private.err('forbidden','للمالك فقط'); end if;
  if not private.recent_auth(10) then perform private.err('reauth','أعد إدخال كلمة السر لتأكيد العملية'); end if;
  if (select count(*) from public.organization_members where org_id = t.org_id and role = 'OWNER' and status = 'active' and id <> p_member) < 1 then
    perform private.err('last_owner','لا يمكن إزالة آخر مالك للشركة');
  end if;
  if p_new_role = 'OWNER' or not exists (select 1 from public.roles where key = p_new_role) then perform private.err('bad_role','دور غير صالح'); end if;
  update public.organization_members set role = p_new_role, updated_at = now() where id = p_member;
  perform private.audit(t.org_id, 'owner.remove', 'member', p_member::text, null, jsonb_build_object('role','OWNER'), jsonb_build_object('role', p_new_role));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- الشركة ----------
create or replace function public.update_organization(p_org uuid, p_name text, p_offline_hours int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o record;
begin
  perform private.need(p_org, 'organization.manage');
  select * into o from public.organizations where id = p_org;
  update public.organizations set name = left(trim(p_name),120), offline_hours = greatest(1, least(coalesce(p_offline_hours,24),720)), updated_at = now() where id = p_org;
  perform private.audit(p_org, 'organization.update', 'organization', p_org::text, null, jsonb_build_object('name',o.name,'offline_hours',o.offline_hours), jsonb_build_object('name',p_name,'offline_hours',p_offline_hours));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.regenerate_join_code(p_org uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c text;
begin
  perform private.need(p_org, 'users.invite');
  loop
    c := upper(substr(translate(encode(extensions.gen_random_bytes(9),'base64'),'+/=IO01l',''),1,8));
    exit when length(c) = 8 and not exists (select 1 from public.organizations where join_code = c);
  end loop;
  update public.organizations set join_code = c, updated_at = now() where id = p_org;
  perform private.audit(p_org, 'organization.join_code', 'organization', p_org::text);
  return jsonb_build_object('ok', true, 'join_code', c);
end $$;

create or replace function public.admin_overview(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.need(p_org, 'users.view');
  return jsonb_build_object(
    'members', (select count(*) from public.organization_members where org_id = p_org and status <> 'pending'),
    'active', (select count(*) from public.organization_members where org_id = p_org and status = 'active'),
    'suspended', (select count(*) from public.organization_members where org_id = p_org and status in ('suspended','disabled')),
    'pending_requests', (select count(*) from public.join_requests where org_id = p_org and status = 'pending'),
    'open_invitations', (select count(*) from public.invitations where org_id = p_org and used_at is null and revoked_at is null and expires_at > now()),
    'projects', (select count(*) from public.projects where org_id = p_org),
    'last_activity', (select max(created_at) from public.audit_logs where org_id = p_org));
end $$;

-- ---------- سجل النشاطات ----------
create or replace function public.list_audit(p_org uuid, p_actor uuid default null, p_action text default null, p_from timestamptz default null,
  p_to timestamptz default null, p_project uuid default null, p_limit int default 100, p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.need(p_org, 'audit.view');
  return coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from (
    select id, actor_id, actor_name, action, entity_type, entity_id, project_id, old_value, new_value, device, result, created_at
    from public.audit_logs where org_id = p_org
      and (p_actor is null or actor_id = p_actor) and (p_action is null or action like p_action||'%')
      and (p_from is null or created_at >= p_from) and (p_to is null or created_at < p_to) and (p_project is null or project_id = p_project)
      and (p_before is null or id < p_before)
    order by id desc limit greatest(1, least(coalesce(p_limit,100), 500))) a), '[]');
end $$;

-- ---------- الإشعارات ----------
create or replace function public.my_notifications(p_limit int default 50) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('unread', (select count(*) from public.notifications where user_id = auth.uid() and read_at is null),
    'items', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (select id, kind, title, body, data, read_at, created_at from public.notifications
      where user_id = auth.uid() order by created_at desc limit greatest(1, least(coalesce(p_limit,50),200))) n), '[]'));
$$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.set_my_preferences(p_prefs jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then perform private.err('no_auth','يلزم تسجيل الدخول'); end if;
  insert into public.user_preferences(user_id, prefs) values (auth.uid(), coalesce(p_prefs,'{}'))
  on conflict (user_id) do update set prefs = excluded.prefs, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- ---------- الأجهزة ----------
create or replace function public.register_device(p_device_key text, p_name text, p_platform text, p_app_version text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; isnew boolean := false; m record;
begin
  if auth.uid() is null then perform private.err('no_auth','يلزم تسجيل الدخول'); end if;
  select * into d from public.devices where user_id = auth.uid() and device_key = p_device_key;
  if not found then
    insert into public.devices(user_id, device_key, name, platform, app_version) values (auth.uid(), left(p_device_key,80), left(coalesce(p_name,''),120), left(coalesce(p_platform,''),40), left(coalesce(p_app_version,''),40)) returning * into d;
    isnew := true;
    for m in select org_id from public.organization_members where user_id = auth.uid() and status = 'active' loop
      perform private.audit(m.org_id, 'device.new', 'device', d.id::text, null, null, jsonb_build_object('name', p_name, 'platform', p_platform));
      perform private.notify(m.org_id, auth.uid(), 'new_device', 'تسجيل دخول من جهاز جديد', coalesce(nullif(p_name,''),'جهاز')||' — '||coalesce(p_platform,''), jsonb_build_object('device_id', d.id));
    end loop;
  elsif d.revoked_at is not null then
    return jsonb_build_object('ok', false, 'revoked', true, 'id', d.id);
  else
    update public.devices set last_seen_at = now(), name = left(coalesce(p_name,name),120), app_version = left(coalesce(p_app_version,app_version),40) where id = d.id;
  end if;
  return jsonb_build_object('ok', true, 'new', isnew, 'id', d.id, 'revoked', false);
end $$;

-- عند تسجيل الدخول من جديد على جهاز سبق إنهاء جلسته: يعيد تفعيله (الدخول بكلمة السر يعتبر تصريحاً جديداً)
create or replace function public.reactivate_my_device(p_device_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not private.recent_auth(5) then perform private.err('reauth','يلزم تسجيل دخول جديد'); end if;
  update public.devices set revoked_at = null, last_seen_at = now() where user_id = auth.uid() and device_key = p_device_key;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- الصلاحيات على الدوال ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('my_context','update_my_profile','submit_join_request','update_my_join_request','create_invitation','list_invitations',
             'revoke_invitation','accept_invitation','admin_list_requests','approve_join_request','reject_join_request','admin_list_members','set_member_access',
             'set_member_status','revoke_member_sessions','revoke_my_device','admin_list_projects','create_project_basic','assign_member_projects','set_project_member_perms',
             'add_owner','remove_owner','update_organization','regenerate_join_code','admin_overview','list_audit','my_notifications','mark_notifications_read',
             'set_my_preferences','register_device','reactivate_my_device') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
revoke all on all functions in schema private from public, anon;
grant execute on function private.has_perm(uuid,text), private.is_active_member(uuid), private.can_project(uuid,text),
  private.my_member(uuid), private.member_perms(uuid), private.project_perms(uuid,uuid), private.role_perms(text) to authenticated;

notify pgrst, 'reload schema';

-- ===================== migrations/20261217130000_v2_developer.sql =====================
-- UniPower 2.0 — وضع المطوّر (معاينة البرنامج بصلاحيات دور آخر + أدوات تشخيص)
-- العلامة تُمنح وتُسحب من SQL Editor فقط عبر private.set_developer، ولا توجد أي دالة في البرنامج تغيّرها.
-- المعاينة تقلّل الصلاحيات في الواجهة فقط؛ الخادم يبقى يحاسب بالصلاحيات الحقيقية.

create table if not exists private.developers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now(),
  note text
);
revoke all on private.developers from public, anon, authenticated;

create or replace function private.is_developer() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists(select 1 from private.developers where user_id = auth.uid());
$$;

create or replace function private.set_developer(p_email text, p_on boolean default true) returns text
language plpgsql security definer set search_path = public, auth as $$
declare v uuid;
begin
  select id into v from auth.users where lower(email) = lower(trim(p_email));
  if v is null then return 'لا يوجد مستخدم بهذا الإيميل: '||p_email; end if;
  if p_on then
    insert into private.developers(user_id, note) values (v, 'SQL Editor') on conflict (user_id) do nothing;
    return 'تم: '||p_email||' أصبح مطوّراً';
  else
    delete from private.developers where user_id = v;
    return 'تم: سُحب وضع المطوّر من '||p_email;
  end if;
end $$;
revoke all on function private.set_developer(text, boolean) from public, anon, authenticated;

-- سياق المستخدم + is_developer
create or replace function public.my_context() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare u record;
begin
  if auth.uid() is null then perform private.err('no_auth','يلزم تسجيل الدخول'); end if;
  select id, email, email_confirmed_at, last_sign_in_at into u from auth.users where id = auth.uid();
  return jsonb_build_object(
    'server_time', now(),
    'user', jsonb_build_object('id', u.id, 'email', u.email, 'email_confirmed', u.email_confirmed_at is not null, 'last_sign_in_at', u.last_sign_in_at),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = u.id),
    'memberships', coalesce((select jsonb_agg(private.member_json(m.id) || jsonb_build_object(
          'org_name', o.name, 'offline_hours', o.offline_hours,
          'join_code', case when 'users.invite' = any(private.member_perms(m.id)) then o.join_code end,
          'request', (select jsonb_build_object('id', j.id, 'status', j.status, 'created_at', j.created_at, 'reason', j.reason,
                        'full_name', j.full_name, 'phone', j.phone, 'job_title', j.job_title, 'note', j.note)
                      from public.join_requests j where j.org_id = m.org_id and j.user_id = m.user_id order by j.created_at desc limit 1))
        order by m.joined_at) from public.organization_members m join public.organizations o on o.id = m.org_id where m.user_id = u.id), '[]'),
    'roles', (select jsonb_agg(jsonb_build_object('key',key,'name',name_ar,'rank',rank) order by rank desc) from public.roles),
    'permissions', (select jsonb_agg(jsonb_build_object('key',key,'grp',grp,'name',name_ar) order by sort) from public.permissions),
    'role_permissions', (select jsonb_object_agg(r.key, to_jsonb(private.role_perms(r.key))) from public.roles r),
    'is_developer', exists(select 1 from private.developers d where d.user_id = u.id));
end $$;

-- تسجيل دخول/خروج المعاينة في سجل النشاطات
create or replace function public.dev_log(p_org uuid, p_action text, p_detail jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not private.is_developer() then perform private.err('forbidden','هذه الأداة للمطوّر فقط'); end if;
  if not private.is_active_member(p_org) then perform private.err('not_member','لست عضواً نشطاً'); end if;
  if p_action not in ('dev.preview_start','dev.preview_end','dev.simulate_offline') then perform private.err('bad_action','عملية غير معروفة'); end if;
  perform private.audit(p_org, p_action, 'developer', auth.uid()::text, null, null, coalesce(p_detail,'{}'::jsonb));
  return jsonb_build_object('ok', true);
end $$;

-- معلومات تشخيص من الخادم (للمطوّر فقط)
create or replace function public.dev_diag() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare c jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}');
begin
  if not private.is_developer() then perform private.err('forbidden','هذه الأداة للمطوّر فقط'); end if;
  return jsonb_build_object(
    'server_time', now(),
    'db_version', current_setting('server_version'),
    'user_id', auth.uid(),
    'session_id', c->>'session_id',
    'token_expires', to_timestamp((c->>'exp')::bigint),
    'aal', c->>'aal',
    'amr', c->'amr',
    'recent_auth', private.recent_auth(10),
    'active_sessions', (select count(*) from auth.sessions s where s.user_id = auth.uid()),
    'memberships', coalesce((select jsonb_agg(jsonb_build_object('org', o.name, 'role', m.role, 'status', m.status,
        'server_perms', to_jsonb(private.member_perms(m.id)))) from public.organization_members m
        join public.organizations o on o.id = m.org_id where m.user_id = auth.uid()), '[]'));
end $$;

revoke all on function public.dev_log(uuid, text, jsonb), public.dev_diag() from public, anon;
grant execute on function public.dev_log(uuid, text, jsonb), public.dev_diag() to authenticated;
grant execute on function public.my_context() to authenticated;
notify pgrst, 'reload schema';

-- ===================== migrations/20261218100000_v2_data.sql =====================
-- UniPower 2.0 — المرحلة 2: بيانات الشركة على السحابة
-- المشاريع، الحسابات، الدفعات، المصاريف، دفعات الشركاء، المستندات (فواتير/عروض/مصانعة)، التكاليف،
-- تصاميم المنصات، الكتالوج والختم والإعدادات، ترقيم المستندات من الخادم.
--
-- المبدأ: لا قراءة ولا كتابة مباشرة على هذه الجداول من البرنامج (RLS بدون سياسات = رفض).
-- كل الوصول عبر sync_pull / sync_push (SECURITY DEFINER) التي تتحقق من العضوية والصلاحيات
-- وتحذف الحقول المالية قبل الإرسال لمن لا يملك صلاحيتها، فلا تصل لجهازه أصلاً.
-- آمن لإعادة التشغيل.

create sequence if not exists public.sync_seq;

create or replace function private.touch_seq() returns trigger
language plpgsql as $$
begin
  new.seq := nextval('public.sync_seq');
  new.updated_at := now();
  return new;
end $$;

-- ===================== المشاريع (توسعة الجدول الموجود) =====================
alter table public.projects add column if not exists phone      text;
alter table public.projects add column if not exists place      text;
alter table public.projects add column if not exists currency   text;
alter table public.projects add column if not exists notes      text;
alter table public.projects add column if not exists created_ms bigint;
alter table public.projects add column if not exists extra      jsonb not null default '{}';
alter table public.projects add column if not exists deleted    boolean not null default false;
alter table public.projects add column if not exists seq        bigint;
update public.projects set legacy_id = 'c-' || id::text where legacy_id is null;
alter table public.projects alter column legacy_id set default ('c-' || gen_random_uuid()::text);
update public.projects set seq = nextval('public.sync_seq') where seq is null;
alter table public.projects alter column seq set not null;
create index if not exists projects_seq on public.projects(org_id, seq);
drop trigger if exists projects_seq on public.projects;
create trigger projects_seq before insert or update on public.projects for each row execute function private.touch_seq();

-- ===================== حسابات المشروع (الشركاء، التصفية، المستندات المستبعدة) =====================
create table if not exists public.project_finance (
  project_id  uuid primary key references public.projects(id) on delete cascade,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  split       jsonb not null default '[]',
  settled     text not null default '',
  settle_snap jsonb,
  excl        jsonb not null default '{}',
  extra       jsonb not null default '{}',
  rev         int not null default 1,
  seq         bigint not null default nextval('public.sync_seq'),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id)
);
create index if not exists project_finance_seq on public.project_finance(org_id, seq);
drop trigger if exists project_finance_seq on public.project_finance;
create trigger project_finance_seq before insert or update on public.project_finance for each row execute function private.touch_seq();

-- ===================== الدفعات / المصاريف / دفعات الشركاء =====================
create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  key         text not null,
  project_id  uuid not null references public.projects(id) on delete cascade,
  pay_date    text,
  amount      numeric(18,4) not null default 0,
  note        text,
  extra       jsonb not null default '{}',
  rev         int not null default 1,
  deleted     boolean not null default false,
  seq         bigint not null default nextval('public.sync_seq'),
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id),
  unique (org_id, key)
);
create index if not exists payments_seq on public.payments(org_id, seq);
create index if not exists payments_project on public.payments(project_id);
drop trigger if exists payments_seq on public.payments;
create trigger payments_seq before insert or update on public.payments for each row execute function private.touch_seq();

create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  key         text not null,
  project_id  uuid not null references public.projects(id) on delete cascade,
  exp_date    text,
  amount      numeric(18,4) not null default 0,
  kind        text,
  note        text,
  extra       jsonb not null default '{}',
  rev         int not null default 1,
  deleted     boolean not null default false,
  seq         bigint not null default nextval('public.sync_seq'),
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id),
  unique (org_id, key)
);
create index if not exists expenses_seq on public.expenses(org_id, seq);
create index if not exists expenses_project on public.expenses(project_id);
drop trigger if exists expenses_seq on public.expenses;
create trigger expenses_seq before insert or update on public.expenses for each row execute function private.touch_seq();

create table if not exists public.ledger (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  key         text not null,
  led_date    text,
  who         text,
  amount      numeric(18,4) not null default 0,
  currency    text,
  note        text,
  extra       jsonb not null default '{}',
  rev         int not null default 1,
  deleted     boolean not null default false,
  seq         bigint not null default nextval('public.sync_seq'),
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id),
  unique (org_id, key)
);
create index if not exists ledger_seq on public.ledger(org_id, seq);
drop trigger if exists ledger_seq on public.ledger;
create trigger ledger_seq before insert or update on public.ledger for each row execute function private.touch_seq();

-- ===================== المستندات =====================
-- prefix: UP (فاتورة بيع) / QT (عرض سعر) / MS (فاتورة مصانعة) / OT (غير ذلك)
create table if not exists public.documents (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  prefix      text not null default 'UP',
  number      text not null,
  doc_kind    text not null default 'inv',
  project_id  uuid references public.projects(id) on delete set null,
  customer    text,
  doc_date    text,
  meta        jsonb not null default '{}',
  body        jsonb not null default '{}',
  rev         int not null default 1,
  deleted     boolean not null default false,
  seq         bigint not null default nextval('public.sync_seq'),
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id),
  unique (org_id, number)            -- يشمل المحذوف: الرقم لا يُعاد استخدامه
);
create index if not exists documents_seq on public.documents(org_id, seq);
create index if not exists documents_project on public.documents(project_id);
drop trigger if exists documents_seq on public.documents;
create trigger documents_seq before insert or update on public.documents for each row execute function private.touch_seq();

-- الجزء المالي الخاص بالمستند: تكلفة كل بند (finance.view_costs) ودفعات فاتورة المصانعة (finance.view)
create table if not exists public.document_private (
  document_id uuid primary key references public.documents(id) on delete cascade,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  costs       jsonb not null default '[]',
  pays        jsonb not null default '[]',
  rev         int not null default 1,
  seq         bigint not null default nextval('public.sync_seq'),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id)
);
create index if not exists document_private_seq on public.document_private(org_id, seq);
drop trigger if exists document_private_seq on public.document_private;
create trigger document_private_seq before insert or update on public.document_private for each row execute function private.touch_seq();

create table if not exists public.number_seqs (
  org_id  uuid not null references public.organizations(id) on delete cascade,
  prefix  text not null check (prefix ~ '^[A-Z]{2,4}$'),
  last    int not null default 0 check (last >= 0),
  primary key (org_id, prefix)
);

-- ===================== تصاميم المنصات =====================
create table if not exists public.solar_designs (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  key         text not null,
  project_id  uuid references public.projects(id) on delete set null,
  name        text,
  body        jsonb not null default '{}',
  rev         int not null default 1,
  deleted     boolean not null default false,
  seq         bigint not null default nextval('public.sync_seq'),
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id),
  unique (org_id, key)
);
create index if not exists solar_designs_seq on public.solar_designs(org_id, seq);
drop trigger if exists solar_designs_seq on public.solar_designs;
create trigger solar_designs_seq before insert or update on public.solar_designs for each row execute function private.touch_seq();

-- ===================== مستندات الشركة المفردة =====================
create table if not exists public.org_docs (
  org_id      uuid not null references public.organizations(id) on delete cascade,
  key         text not null check (key in ('catalog','stamp','solar_settings','solar_templates','project_defs')),
  body        jsonb,
  rev         int not null default 1,
  seq         bigint not null default nextval('public.sync_seq'),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id),
  primary key (org_id, key)
);
create index if not exists org_docs_seq on public.org_docs(org_id, seq);
drop trigger if exists org_docs_seq on public.org_docs;
create trigger org_docs_seq before insert or update on public.org_docs for each row execute function private.touch_seq();

-- منع تكرار العمليات (إعادة الإرسال بعد انقطاع)
create table if not exists public.sync_ops (
  op_id      uuid primary key,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  user_id    uuid not null,
  result     jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists sync_ops_time on public.sync_ops(created_at);

do $$ declare t text; begin
  foreach t in array array['project_finance','payments','expenses','ledger','documents','document_private','number_seqs','solar_designs','org_docs','sync_ops'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke insert, update, delete on public.projects from authenticated;

-- ===================== أدوات مساعدة =====================
-- حذف تكلفة البنود (المفتاح "c" داخل عناصر المصفوفات) من أي مستند
create or replace function private.strip_costs(j jsonb, in_arr boolean default false) returns jsonb
language sql immutable as $$
  select case jsonb_typeof(j)
    when 'object' then coalesce((select jsonb_object_agg(k, private.strip_costs(v, false)) from jsonb_each(j) e(k, v)
                                  where not (in_arr and k = 'c')), '{}'::jsonb)
    when 'array'  then coalesce((select jsonb_agg(private.strip_costs(v, true) order by i) from jsonb_array_elements(j) with ordinality a(v, i)), '[]'::jsonb)
    else j end;
$$;

-- صلاحيات المستخدم على مشروع (مع صلاحيات الشركة عند عدم وجود مشروع)
create or replace function private.perms_for(p_org uuid, p_project uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare m uuid;
begin
  if p_project is not null then return private.project_perms(p_project); end if;
  select id into m from public.organization_members where org_id = p_org and user_id = auth.uid() and status = 'active';
  if m is null then return '{}'; end if;
  return private.member_perms(m);
end $$;

create or replace function private.num_part(p_number text, p_prefix text) returns int
language sql immutable as $$
  select case when p_number ~ ('^' || p_prefix || '-[0-9]{1,9}$') then substring(p_number from length(p_prefix) + 2)::int else null end;
$$;

create or replace function private.prefix_of(p_number text) returns text
language sql immutable as $$
  select case when p_number ~ '^[A-Za-z]{2,4}-[0-9]+$' then upper(split_part(p_number, '-', 1)) else 'OT' end;
$$;

-- الرقم التالي المتاح (بدون حجز)
create or replace function private.next_number(p_org uuid, p_prefix text) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_last int; v_max int;
begin
  select last into v_last from public.number_seqs where org_id = p_org and prefix = p_prefix;
  select max(private.num_part(number, p_prefix)) into v_max from public.documents where org_id = p_org and prefix = p_prefix;
  return p_prefix || '-' || lpad((greatest(coalesce(v_last, 0), coalesce(v_max, 0)) + 1)::text, 4, '0');
end $$;

create or replace function private.bump_seq(p_org uuid, p_prefix text, p_number text) returns void
language plpgsql security definer set search_path = public as $$
declare n int := private.num_part(p_number, p_prefix);
begin
  if n is null or p_prefix = 'OT' then return; end if;
  insert into public.number_seqs(org_id, prefix, last) values (p_org, p_prefix, n)
  on conflict (org_id, prefix) do update set last = greatest(public.number_seqs.last, excluded.last);
end $$;

create or replace function private.project_by_key(p_org uuid, p_key text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.projects where org_id = p_org and legacy_id = p_key;
$$;

create or replace function private.is_settled(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select settled <> '' from public.project_finance where project_id = p_project), false);
$$;

-- نسخ الحقول المعروفة، والبقية في extra
create or replace function private.without(j jsonb, keys text[]) returns jsonb
language sql immutable as $$
  select coalesce((select jsonb_object_agg(k, v) from jsonb_each(coalesce(j,'{}'::jsonb)) e(k, v) where not (k = any(keys))), '{}'::jsonb);
$$;

-- ===================== السحب =====================
-- يعيد كل ما تغيّر بعد p_since مما يحق للمستخدم رؤيته، بعد حذف الحقول التي لا يملك صلاحيتها.
-- vis: بصمة الصلاحيات والمشاريع الظاهرة؛ إذا تغيّرت يعيد البرنامج المزامنة من الصفر.
create or replace function public.sync_pull(p_org uuid, p_since bigint default 0, p_limit int default 500) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_member uuid; v_perms text[]; v_rows jsonb; v_max bigint; v_more boolean; v_vis text; v_lim int := least(greatest(coalesce(p_limit,500),1),2000);
begin
  select id into v_member from public.organization_members where org_id = p_org and user_id = auth.uid() and status = 'active';
  if v_member is null then perform private.err('not_member','لست عضواً نشطاً في هذه الشركة'); end if;
  v_perms := private.member_perms(v_member);

  create temp table if not exists _vp(project_id uuid primary key, perms text[]) on commit drop;
  truncate _vp;
  insert into _vp select p.id, private.project_perms(p.id) from public.projects p where p.org_id = p_org;
  delete from _vp where perms = '{}';

  select md5(coalesce(string_agg(project_id::text || ':' || array_to_string(perms, ','), '|' order by project_id), '') || '#' || array_to_string(v_perms, ','))
    into v_vis from _vp;

  with r as (
    -- المشاريع
    select p.seq, jsonb_build_object('t','prj','key',p.legacy_id,'id',p.id,'rev',p.version,'del',p.deleted,
      'data', case when p.deleted then null else jsonb_build_object('name',p.name,'phone',p.phone,'place',p.place,'cur',p.currency,
              'notes',p.notes,'created',p.created_ms,'extra',p.extra) end) as row
      from public.projects p join _vp v on v.project_id = p.id
     where p.org_id = p_org and p.seq > p_since
    union all
    select f.seq, jsonb_build_object('t','pfin','key',p.legacy_id,'rev',f.rev,'del',false,
      'data', jsonb_build_object('split',f.split,'settled',f.settled,'settleSnap',f.settle_snap,'excl',f.excl,'extra',f.extra))
      from public.project_finance f join public.projects p on p.id = f.project_id join _vp v on v.project_id = p.id
     where f.org_id = p_org and f.seq > p_since and 'finance.view' = any(v.perms)
    union all
    select x.seq, jsonb_build_object('t','pay','key',x.key,'rev',x.rev,'del',x.deleted,
      'data', case when x.deleted then null else jsonb_build_object('project',p.legacy_id,'d',x.pay_date,'a',x.amount,'n',x.note,'extra',x.extra) end)
      from public.payments x join public.projects p on p.id = x.project_id join _vp v on v.project_id = p.id
     where x.org_id = p_org and x.seq > p_since and 'finance.view' = any(v.perms)
    union all
    select x.seq, jsonb_build_object('t','exp','key',x.key,'rev',x.rev,'del',x.deleted,
      'data', case when x.deleted then null else jsonb_build_object('project',p.legacy_id,'d',x.exp_date,'a',x.amount,'k',x.kind,'n',x.note,'extra',x.extra) end)
      from public.expenses x join public.projects p on p.id = x.project_id join _vp v on v.project_id = p.id
     where x.org_id = p_org and x.seq > p_since and 'finance.view_costs' = any(v.perms)
    union all
    select x.seq, jsonb_build_object('t','led','key',x.key,'rev',x.rev,'del',x.deleted,
      'data', case when x.deleted then null else jsonb_build_object('d',x.led_date,'who',x.who,'a',x.amount,'cur',x.currency,'n',x.note,'extra',x.extra) end)
      from public.ledger x
     where x.org_id = p_org and x.seq > p_since and 'finance.view_profit' = any(v_perms)
    union all
    -- المستندات: تظهر لمن يملك invoices.view على مشروعها، أو (بدون مشروع) لمن يملك invoices.view و projects.view_all
    select d.seq, jsonb_build_object('t','doc','key',d.id,'rev',d.rev,'del',d.deleted,'no',d.number,
      'data', case when d.deleted then null else jsonb_build_object('project',p.legacy_id,'meta',d.meta,'body',d.body) end)
      from public.documents d left join public.projects p on p.id = d.project_id left join _vp v on v.project_id = d.project_id
     where d.org_id = p_org and d.seq > p_since
       and case when d.project_id is null then 'invoices.view' = any(v_perms) and 'projects.view_all' = any(v_perms)
                else v.perms is not null and 'invoices.view' = any(v.perms) end
    union all
    select dp.seq, jsonb_build_object('t','dpriv','key',d.id,'rev',dp.rev,'del',false,
      'data', jsonb_build_object(
        'costs', case when 'finance.view_costs' = any(coalesce(v.perms, v_perms)) then dp.costs else null end,
        'pays',  case when 'finance.view' = any(coalesce(v.perms, v_perms)) then dp.pays else null end))
      from public.document_private dp join public.documents d on d.id = dp.document_id left join _vp v on v.project_id = d.project_id
     where dp.org_id = p_org and dp.seq > p_since and not d.deleted
       and case when d.project_id is null then 'invoices.view' = any(v_perms) and 'projects.view_all' = any(v_perms)
                else v.perms is not null and 'invoices.view' = any(v.perms) end
       and ('finance.view_costs' = any(coalesce(v.perms, v_perms)) or 'finance.view' = any(coalesce(v.perms, v_perms)))
    union all
    select s.seq, jsonb_build_object('t','sol','key',s.key,'rev',s.rev,'del',s.deleted,
      'data', case when s.deleted then null else jsonb_build_object('project',p.legacy_id,'name',s.name,'body',s.body) end)
      from public.solar_designs s left join public.projects p on p.id = s.project_id left join _vp v on v.project_id = s.project_id
     where s.org_id = p_org and s.seq > p_since
       and case when s.project_id is null then 'solar.view' = any(v_perms) else v.perms is not null and 'solar.view' = any(v.perms) end
    union all
    select o.seq, jsonb_build_object('t','org','key',o.key,'rev',o.rev,'del',false,'data',o.body)
      from public.org_docs o
     where o.org_id = p_org and o.seq > p_since
       and case o.key when 'catalog' then 'invoices.view' = any(v_perms) or 'solar.view' = any(v_perms)
                      when 'stamp' then true
                      when 'solar_settings' then 'solar.view' = any(v_perms)
                      when 'solar_templates' then 'solar.view' = any(v_perms)
                      when 'project_defs' then 'finance.view_profit' = any(v_perms)
                      else false end
  ), lim as (select seq, row from r order by seq limit v_lim + 1)
  select coalesce(jsonb_agg(row order by seq) filter (where rn <= v_lim), '[]'::jsonb),
         max(seq) filter (where rn <= v_lim), count(*) > v_lim
    into v_rows, v_max, v_more
    from (select seq, row, row_number() over (order by seq) rn from lim) z;

  return jsonb_build_object('rows', v_rows, 'next', coalesce(v_max, p_since), 'more', coalesce(v_more,false), 'vis', v_vis,
                            'server_seq', (select last_value from public.sync_seq));
end $$;

-- ===================== الدفع =====================
-- p_ops: [{op_id, t, key, base_rev, del, data}]  — النتيجة لكل عملية:
--   ok {rev, id?, no?, renumbered?} | conflict {server:{rev,del,data}} | denied {msg} | error {msg}
create or replace function private.op_result(s text, extra jsonb default '{}') returns jsonb
language sql immutable as $$ select jsonb_build_object('status', s) || coalesce(extra,'{}'::jsonb) $$;

create or replace function private.push_one(p_org uuid, op jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t text := op->>'t'; k text := op->>'key'; brev int := coalesce((op->>'base_rev')::int, 0);
  del boolean := coalesce((op->>'del')::boolean, false); d jsonb := coalesce(op->'data', '{}'::jsonb);
  v_uid uuid := auth.uid(); perms text[]; v_pid uuid; v_proj record; v_row record; v_doc public.documents%rowtype; v_new_rev int; v_no text; v_prefix text; v_req text; ren boolean := false;
  org_perms text[];
begin
  org_perms := private.perms_for(p_org, null);

  -- ---------- المشاريع ----------
  if t = 'prj' then
    select * into v_proj from public.projects where org_id = p_org and legacy_id = k;
    if v_proj.id is null then
      if del then return private.op_result('ok', jsonb_build_object('rev',0)); end if;
      if not ('projects.create' = any(org_perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية إنشاء مشروع')); end if;
      insert into public.projects(org_id, legacy_id, name, phone, place, currency, notes, created_ms, extra, created_by, updated_by, version)
      values (p_org, k, coalesce(nullif(d->>'name',''),'مشروع'), d->>'phone', d->>'place', d->>'cur', d->>'notes', (d->>'created')::bigint,
              coalesce(d->'extra','{}'), v_uid, v_uid, 1) returning * into v_proj;
      insert into public.project_finance(project_id, org_id, updated_by) values (v_proj.id, p_org, v_uid) on conflict do nothing;
      -- منشئ المشروع يصبح عضواً فيه (ليراه إن لم يملك view_all)
      insert into public.project_members(project_id, user_id, project_role) values (v_proj.id, v_uid, 'member') on conflict do nothing;
      perform private.audit(p_org, 'project.create', 'project', v_proj.id::text, v_proj.id, null, jsonb_build_object('name', v_proj.name));
      return private.op_result('ok', jsonb_build_object('rev', 1, 'id', v_proj.id));
    end if;
    perms := private.project_perms(v_proj.id);
    if perms = '{}' then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية على هذا المشروع')); end if;
    if v_proj.version <> brev then
      return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', v_proj.version, 'del', v_proj.deleted,
        'data', case when v_proj.deleted then null else jsonb_build_object('name',v_proj.name,'phone',v_proj.phone,'place',v_proj.place,'cur',v_proj.currency,'notes',v_proj.notes,'created',v_proj.created_ms,'extra',v_proj.extra) end)));
    end if;
    if del then
      if not ('projects.delete' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية حذف المشروع')); end if;
      if private.is_settled(v_proj.id) and not ('finance.reopen_settlement' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','المشروع مصفّى')); end if;
      update public.projects set deleted = true, version = version + 1, updated_by = v_uid where id = v_proj.id returning version into v_new_rev;
      perform private.audit(p_org, 'project.delete', 'project', v_proj.id::text, v_proj.id, jsonb_build_object('name', v_proj.name), null);
      return private.op_result('ok', jsonb_build_object('rev', v_new_rev));
    end if;
    if not ('projects.edit' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل المشروع')); end if;
    update public.projects set name = coalesce(nullif(d->>'name',''), name), phone = d->>'phone', place = d->>'place', currency = d->>'cur',
           notes = d->>'notes', created_ms = coalesce((d->>'created')::bigint, created_ms), extra = coalesce(d->'extra','{}'),
           deleted = false, version = version + 1, updated_by = v_uid
     where id = v_proj.id returning version into v_new_rev;
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev));

  -- ---------- حسابات المشروع ----------
  elsif t = 'pfin' then
    v_pid := private.project_by_key(p_org, k);
    if v_pid is null then return private.op_result('error', jsonb_build_object('msg','المشروع غير موجود على السحابة بعد')); end if;
    perms := private.project_perms(v_pid);
    if not ('finance.view' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية الحسابات')); end if;
    insert into public.project_finance(project_id, org_id, updated_by) values (v_pid, p_org, v_uid) on conflict do nothing;
    select * into v_row from public.project_finance where project_id = v_pid for update;
    -- base_rev = 0 من جهاز يرفع مشروعاً جديداً: مقبول ما دام سجل الحسابات لم يُعدَّل بعد (rev = 1)
    if v_row.rev <> brev and not (brev = 0 and v_row.rev = 1) then
      return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', v_row.rev, 'del', false,
        'data', jsonb_build_object('split',v_row.split,'settled',v_row.settled,'settleSnap',v_row.settle_snap,'excl',v_row.excl,'extra',v_row.extra))));
    end if;
    if coalesce(d->'split','[]') is distinct from v_row.split and not ('finance.manage_shares' = any(perms)) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل حصص الشركاء')); end if;
    if coalesce(d->>'settled','') <> v_row.settled then
      if coalesce(d->>'settled','') <> '' and not ('finance.settle' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تصفية المشروع')); end if;
      if coalesce(d->>'settled','') = '' and not ('finance.reopen_settlement' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية إعادة فتح التصفية')); end if;
      perform private.audit(p_org, case when coalesce(d->>'settled','') = '' then 'project.reopen' else 'project.settle' end, 'project', v_pid::text, v_pid,
                            jsonb_build_object('settled', v_row.settled), jsonb_build_object('settled', d->>'settled'));
    elsif v_row.settled <> '' and (coalesce(d->'excl','{}') is distinct from v_row.excl or coalesce(d->'split','[]') is distinct from v_row.split) and not ('finance.reopen_settlement' = any(perms)) then
      return private.op_result('denied', jsonb_build_object('msg','المشروع مصفّى — التعديل يحتاج صلاحية إعادة فتح التصفية'));
    end if;
    if coalesce(d->'excl','{}') is distinct from v_row.excl and not ('projects.edit' = any(perms)) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل المشروع')); end if;
    update public.project_finance set split = coalesce(d->'split','[]'), settled = coalesce(d->>'settled',''), settle_snap = d->'settleSnap',
           excl = coalesce(d->'excl','{}'), extra = coalesce(d->'extra','{}'), rev = rev + 1, updated_by = v_uid
     where project_id = v_pid returning rev into v_new_rev;
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev));

  -- ---------- الدفعات والمصاريف ----------
  elsif t in ('pay','exp') then
    if t = 'pay' then select * into v_row from (select id, project_id, rev, deleted, pay_date as dd, amount, note, extra, null::text as kind from public.payments where org_id = p_org and key = k) z;
    else select * into v_row from (select id, project_id, rev, deleted, exp_date as dd, amount, note, extra, kind from public.expenses where org_id = p_org and key = k) z; end if;
    v_pid := coalesce(v_row.project_id, private.project_by_key(p_org, d->>'project'));
    if v_pid is null then
      if del then return private.op_result('ok', jsonb_build_object('rev',0)); end if;
      return private.op_result('error', jsonb_build_object('msg','المشروع غير موجود على السحابة بعد'));
    end if;
    perms := private.project_perms(v_pid);
    if not ((t = 'pay' and 'finance.view' = any(perms)) or (t = 'exp' and 'finance.view_costs' = any(perms))) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية الحسابات على هذا المشروع')); end if;
    if v_row.id is not null and v_row.rev <> brev then
      return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', v_row.rev, 'del', v_row.deleted,
        'data', case when v_row.deleted then null else jsonb_build_object('project',(select legacy_id from public.projects where id = v_row.project_id),'d',v_row.dd,'a',v_row.amount,'n',v_row.note,'k',v_row.kind,'extra',v_row.extra) end)));
    end if;
    v_req := case when t = 'pay' then (case when del then 'finance.delete_payment' when v_row.id is null then 'finance.add_payment' else 'finance.edit_payment' end)
                  else (case when del then 'finance.delete_expense' when v_row.id is null then 'finance.add_expense' else 'finance.edit_expense' end) end;
    if not (v_req = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك الصلاحية: ' || v_req)); end if;
    if private.is_settled(v_pid) and not ('finance.reopen_settlement' = any(perms)) then
      return private.op_result('denied', jsonb_build_object('msg','المشروع مصفّى — التعديل يحتاج صلاحية إعادة فتح التصفية')); end if;
    if v_row.id is null then
      if del then return private.op_result('ok', jsonb_build_object('rev',0)); end if;
      if t = 'pay' then
        insert into public.payments(org_id, key, project_id, pay_date, amount, note, extra, created_by, updated_by)
        values (p_org, k, v_pid, d->>'d', coalesce(nullif(d->>'a','')::numeric,0), d->>'n', private.without(d, array['project','d','a','n']), v_uid, v_uid);
      else
        insert into public.expenses(org_id, key, project_id, exp_date, amount, kind, note, extra, created_by, updated_by)
        values (p_org, k, v_pid, d->>'d', coalesce(nullif(d->>'a','')::numeric,0), d->>'k', d->>'n', private.without(d, array['project','d','a','k','n']), v_uid, v_uid);
      end if;
      perform private.audit(p_org, case when t='pay' then 'payment.add' else 'expense.add' end, t, k, v_pid, null, jsonb_build_object('a', d->>'a', 'd', d->>'d', 'n', d->>'n'));
      return private.op_result('ok', jsonb_build_object('rev', 1));
    end if;
    if t = 'pay' then
      update public.payments set deleted = del, pay_date = case when del then pay_date else d->>'d' end,
             amount = case when del then amount else coalesce(nullif(d->>'a','')::numeric,0) end, note = case when del then note else d->>'n' end,
             extra = case when del then extra else private.without(d, array['project','d','a','n']) end, rev = rev + 1, updated_by = v_uid
       where id = v_row.id returning rev into v_new_rev;
    else
      update public.expenses set deleted = del, exp_date = case when del then exp_date else d->>'d' end,
             amount = case when del then amount else coalesce(nullif(d->>'a','')::numeric,0) end, kind = case when del then kind else d->>'k' end,
             note = case when del then note else d->>'n' end, extra = case when del then extra else private.without(d, array['project','d','a','k','n']) end,
             rev = rev + 1, updated_by = v_uid
       where id = v_row.id returning rev into v_new_rev;
    end if;
    perform private.audit(p_org, (case when t='pay' then 'payment.' else 'expense.' end) || case when del then 'delete' else 'edit' end, t, k, v_pid,
                          jsonb_build_object('a', v_row.amount, 'd', v_row.dd), case when del then null else jsonb_build_object('a', d->>'a', 'd', d->>'d') end);
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev));

  -- ---------- دفعات الشركاء ----------
  elsif t = 'led' then
    if not ('finance.manage_shares' = any(org_perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية دفعات الشركاء')); end if;
    select * into v_row from public.ledger where org_id = p_org and key = k for update;
    if v_row.id is not null and v_row.rev <> brev then
      return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', v_row.rev, 'del', v_row.deleted,
        'data', case when v_row.deleted then null else jsonb_build_object('d',v_row.led_date,'who',v_row.who,'a',v_row.amount,'cur',v_row.currency,'n',v_row.note,'extra',v_row.extra) end)));
    end if;
    if v_row.id is null then
      if del then return private.op_result('ok', jsonb_build_object('rev',0)); end if;
      insert into public.ledger(org_id, key, led_date, who, amount, currency, note, extra, created_by, updated_by)
      values (p_org, k, d->>'d', d->>'who', coalesce(nullif(d->>'a','')::numeric,0), d->>'cur', d->>'n', private.without(d, array['d','who','a','cur','n']), v_uid, v_uid);
      perform private.audit(p_org, 'ledger.add', 'ledger', k, null, null, jsonb_build_object('who', d->>'who', 'a', d->>'a'));
      return private.op_result('ok', jsonb_build_object('rev', 1));
    end if;
    update public.ledger set deleted = del, led_date = case when del then led_date else d->>'d' end, who = case when del then who else d->>'who' end,
           amount = case when del then amount else coalesce(nullif(d->>'a','')::numeric,0) end, currency = case when del then currency else d->>'cur' end,
           note = case when del then note else d->>'n' end, extra = case when del then extra else private.without(d, array['d','who','a','cur','n']) end,
           rev = rev + 1, updated_by = v_uid where id = v_row.id returning rev into v_new_rev;
    perform private.audit(p_org, 'ledger.' || case when del then 'delete' else 'edit' end, 'ledger', k, null, jsonb_build_object('who', v_row.who, 'a', v_row.amount), null);
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev));

  -- ---------- المستندات ----------
  elsif t = 'doc' then
    if k is not null and k ~ '^[0-9a-f-]{36}$' then select * into v_doc from public.documents where org_id = p_org and id = k::uuid for update; end if;
    v_pid := case when d ? 'project' and nullif(d->>'project','') is not null then private.project_by_key(p_org, d->>'project') else null end;
    if v_doc.id is not null then
      perms := private.perms_for(p_org, v_doc.project_id);
      if v_doc.project_id is null and not ('projects.view_all' = any(perms)) then perms := '{}'; end if;
      if not ('invoices.view' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية على هذا المستند')); end if;
      if v_doc.rev <> brev then
        return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', v_doc.rev, 'del', v_doc.deleted, 'no', v_doc.number,
          'data', case when v_doc.deleted then null else jsonb_build_object('project',(select legacy_id from public.projects where id = v_doc.project_id),'meta',v_doc.meta,'body',v_doc.body) end)));
      end if;
      if (v_doc.project_id is not null and private.is_settled(v_doc.project_id) or v_pid is not null and private.is_settled(v_pid))
         and not ('finance.reopen_settlement' = any(perms)) and (del or v_pid is distinct from v_doc.project_id or private.strip_costs(d->'body') is distinct from v_doc.body) then
        return private.op_result('denied', jsonb_build_object('msg','المستند تابع لمشروع مصفّى — التعديل يحتاج صلاحية إعادة فتح التصفية'));
      end if;
      if del then
        if not ('invoices.delete' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية حذف المستندات')); end if;
        update public.documents set deleted = true, rev = rev + 1, updated_by = v_uid where id = v_doc.id returning rev into v_new_rev;
        perform private.audit(p_org, 'document.delete', 'document', v_doc.number, v_doc.project_id, jsonb_build_object('no', v_doc.number, 'customer', v_doc.customer), null);
        return private.op_result('ok', jsonb_build_object('rev', v_new_rev));
      end if;
      if not ('invoices.edit' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل المستندات')); end if;
      if v_pid is not null and private.project_perms(v_pid) = '{}' then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية على المشروع المختار')); end if;
      v_no := coalesce(nullif(trim(d->>'no'),''), v_doc.number);
      if v_no <> v_doc.number and exists (select 1 from public.documents where org_id = p_org and number = v_no) then v_no := v_doc.number; ren := true; end if;
      update public.documents set number = v_no, prefix = private.prefix_of(v_no), project_id = v_pid, customer = d->'meta'->>'cust', doc_date = d->'meta'->>'date',
             doc_kind = coalesce(d->'meta'->>'kind', d->'meta'->>'doc', doc_kind), meta = coalesce(d->'meta','{}'), body = private.strip_costs(coalesce(d->'body','{}')),
             rev = rev + 1, updated_by = v_uid where id = v_doc.id returning rev into v_new_rev;
      perform private.bump_seq(p_org, private.prefix_of(v_no), v_no);
    else
      if del then return private.op_result('ok', jsonb_build_object('rev',0)); end if;
      perms := private.perms_for(p_org, v_pid);
      -- مستند بدون مشروع يحتاج «مشاهدة كل المشاريع» (وإلا لن يراه منشئه نفسه)
      if v_pid is null and not ('projects.view_all' = any(org_perms)) then
        return private.op_result('denied', jsonb_build_object('msg','مستند بدون مشروع يحتاج صلاحية «مشاهدة كل المشاريع» — اربطه بمشروع'));
      end if;
      if v_pid is not null and perms = '{}' then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية على المشروع المختار')); end if;
      if not ('invoices.create' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية إنشاء مستندات')); end if;
      if v_pid is not null and private.is_settled(v_pid) and not ('finance.reopen_settlement' = any(perms)) then
        return private.op_result('denied', jsonb_build_object('msg','المشروع مصفّى — إضافة مستند تحتاج صلاحية إعادة فتح التصفية')); end if;
      v_no := nullif(trim(d->>'no'),'');
      v_prefix := upper(coalesce(nullif(d->>'prefix',''), case when v_no is not null then private.prefix_of(v_no) else 'UP' end));
      if v_prefix !~ '^[A-Z]{2,4}$' then v_prefix := 'OT'; end if;
      perform pg_advisory_xact_lock(hashtext(p_org::text || ':' || v_prefix));
      if v_no is null or v_no ~ '^(TMP|مؤقت)' or exists (select 1 from public.documents where org_id = p_org and number = v_no) then
        v_no := private.next_number(p_org, v_prefix); ren := coalesce(nullif(trim(d->>'no'),''),'') <> v_no;
      end if;
      insert into public.documents(org_id, prefix, number, doc_kind, project_id, customer, doc_date, meta, body, created_by, updated_by)
      values (p_org, private.prefix_of(v_no), v_no, coalesce(d->'meta'->>'kind', d->'meta'->>'doc', 'inv'), v_pid, d->'meta'->>'cust', d->'meta'->>'date',
              coalesce(d->'meta','{}'), private.strip_costs(coalesce(d->'body','{}')), v_uid, v_uid)
      returning * into v_doc;
      v_new_rev := 1;
      perform private.bump_seq(p_org, private.prefix_of(v_no), v_no);
      insert into public.document_private(document_id, org_id, updated_by) values (v_doc.id, p_org, v_uid);
      perform private.audit(p_org, 'document.create', 'document', v_no, v_pid, null, jsonb_build_object('no', v_no, 'customer', d->'meta'->>'cust', 'renumbered', ren));
    end if;
    -- الجزء المالي: يُحدَّث فقط لمن يملك صلاحيته، وإلا يبقى كما هو على الخادم
    perms := private.perms_for(p_org, v_pid);
    if d ? 'costs' and 'finance.view_costs' = any(perms) then
      update public.document_private set costs = coalesce(d->'costs','[]'), rev = rev + 1, updated_by = v_uid where document_id = v_doc.id;
    end if;
    if d ? 'pays' and 'finance.view' = any(perms) and ('finance.edit_payment' = any(perms) or 'finance.add_payment' = any(perms)) then
      update public.document_private set pays = coalesce(d->'pays','[]'), rev = rev + 1, updated_by = v_uid
       where document_id = v_doc.id and pays is distinct from coalesce(d->'pays','[]');
    end if;
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev, 'id', v_doc.id, 'no', v_no, 'renumbered', ren));

  -- ---------- تصاميم المنصات ----------
  elsif t = 'sol' then
    select * into v_row from public.solar_designs where org_id = p_org and key = k for update;
    v_pid := case when nullif(d->>'project','') is not null then private.project_by_key(p_org, d->>'project') else null end;
    perms := private.perms_for(p_org, coalesce(v_row.project_id, v_pid));
    if v_row.id is not null and v_row.rev <> brev then
      if not ('solar.view' = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية التصميم')); end if;
      return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', v_row.rev, 'del', v_row.deleted,
        'data', case when v_row.deleted then null else jsonb_build_object('project',(select legacy_id from public.projects where id = v_row.project_id),'name',v_row.name,'body',v_row.body) end)));
    end if;
    v_req := case when del then 'solar.delete' when v_row.id is null then 'solar.create' else 'solar.edit' end;
    if not (v_req = any(perms)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك الصلاحية: ' || v_req)); end if;
    if v_row.id is null then
      if del then return private.op_result('ok', jsonb_build_object('rev',0)); end if;
      insert into public.solar_designs(org_id, key, project_id, name, body, created_by, updated_by)
      values (p_org, k, v_pid, d->>'name', coalesce(d->'body','{}'), v_uid, v_uid);
      return private.op_result('ok', jsonb_build_object('rev', 1));
    end if;
    update public.solar_designs set deleted = del, project_id = case when del then project_id else v_pid end, name = case when del then name else d->>'name' end,
           body = case when del then body else coalesce(d->'body','{}') end, rev = rev + 1, updated_by = v_uid
     where id = v_row.id returning rev into v_new_rev;
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev));

  -- ---------- مستندات الشركة المفردة ----------
  elsif t = 'org' then
    if k not in ('catalog','stamp','solar_settings','solar_templates','project_defs') then return private.op_result('error', jsonb_build_object('msg','نوع غير معروف')); end if;
    if not (case k when 'catalog' then 'invoices.edit' = any(org_perms) or 'settings.manage' = any(org_perms)
                    when 'stamp' then 'settings.manage' = any(org_perms)
                    when 'project_defs' then 'finance.manage_shares' = any(org_perms)
                    when 'solar_templates' then 'solar.edit' = any(org_perms) or 'solar.manage_settings' = any(org_perms)
                    else 'solar.manage_settings' = any(org_perms) end) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل هذا الإعداد'));
    end if;
    select * into v_row from public.org_docs where org_id = p_org and key = k for update;
    if v_row.key is not null and v_row.rev <> brev then
      return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', v_row.rev, 'del', false, 'data', v_row.body)));
    end if;
    if v_row.key is null then
      insert into public.org_docs(org_id, key, body, updated_by) values (p_org, k, d, v_uid);
      v_new_rev := 1;
    else
      update public.org_docs set body = d, rev = rev + 1, updated_by = v_uid where org_id = p_org and key = k returning rev into v_new_rev;
    end if;
    if k = 'stamp' then perform private.audit(p_org, 'settings.stamp', 'org', k, null, null, null); end if;
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev));
  end if;
  return private.op_result('error', jsonb_build_object('msg','نوع عملية غير معروف: ' || coalesce(t,'')));
end $$;

create or replace function public.sync_push(p_org uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare op jsonb; res jsonb := '[]'::jsonb; r jsonb; v_id uuid; v_old jsonb;
begin
  if not private.is_active_member(p_org) then perform private.err('not_member','لست عضواً نشطاً في هذه الشركة'); end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 200 then perform private.err('bad_request','دفعة عمليات غير صالحة'); end if;
  for op in select * from jsonb_array_elements(p_ops) loop
    v_id := nullif(op->>'op_id','')::uuid;
    if v_id is null then res := res || jsonb_build_array(private.op_result('error', jsonb_build_object('msg','op_id مطلوب'))); continue; end if;
    select result into v_old from public.sync_ops where op_id = v_id;
    if v_old is not null then res := res || jsonb_build_array(v_old || jsonb_build_object('replay', true)); continue; end if;
    begin
      r := private.push_one(p_org, op);
    exception when others then
      r := private.op_result('error', jsonb_build_object('msg', sqlerrm));
    end;
    if r->>'status' in ('ok') then
      insert into public.sync_ops(op_id, org_id, user_id, result) values (v_id, p_org, auth.uid(), r) on conflict (op_id) do nothing;
    end if;
    res := res || jsonb_build_array(r);
  end loop;
  return res;
end $$;

-- الرقم التالي لنوع مستند (للعرض في البرنامج قبل الحفظ؛ الرقم النهائي يُثبَّت عند الرفع)
create or replace function public.peek_number(p_org uuid, p_prefix text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_active_member(p_org) then perform private.err('not_member','لست عضواً نشطاً'); end if;
  return private.next_number(p_org, upper(p_prefix));
end $$;

-- إعدادات الترقيم: آخر رقم مستعمل لكل نوع (لا يمكن النزول تحت أعلى رقم موجود)
create or replace function public.list_number_seqs(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_active_member(p_org) then perform private.err('not_member','لست عضواً نشطاً'); end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('prefix', x.prefix, 'last', coalesce(s.last,0),
            'max_used', coalesce((select max(private.num_part(number, x.prefix)) from public.documents where org_id = p_org and prefix = x.prefix),0),
            'next', private.next_number(p_org, x.prefix)) order by x.prefix), '[]')
          from (values ('UP'),('QT'),('MS')) x(prefix) left join public.number_seqs s on s.org_id = p_org and s.prefix = x.prefix);
end $$;

create or replace function public.set_number_start(p_org uuid, p_prefix text, p_last int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_max int; v_old int;
begin
  perform private.need(p_org, 'settings.manage');
  if upper(p_prefix) !~ '^[A-Z]{2,4}$' or p_last < 0 then perform private.err('bad_request','قيمة غير صالحة'); end if;
  select max(private.num_part(number, upper(p_prefix))) into v_max from public.documents where org_id = p_org and prefix = upper(p_prefix);
  if p_last < coalesce(v_max,0) then perform private.err('below_used','لا يمكن أن يكون آخر رقم أقل من أعلى رقم مستعمل (' || v_max || ')'); end if;
  select last into v_old from public.number_seqs where org_id = p_org and prefix = upper(p_prefix);
  insert into public.number_seqs(org_id, prefix, last) values (p_org, upper(p_prefix), p_last)
  on conflict (org_id, prefix) do update set last = excluded.last;
  perform private.audit(p_org, 'settings.numbering', 'org', upper(p_prefix), null, jsonb_build_object('last', v_old), jsonb_build_object('last', p_last));
  return jsonb_build_object('next', private.next_number(p_org, upper(p_prefix)));
end $$;

-- حالة بيانات الشركة على السحابة (لمعالج الرفع الأول)
create or replace function public.org_data_status(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_active_member(p_org) then perform private.err('not_member','لست عضواً نشطاً'); end if;
  return jsonb_build_object(
    'projects', (select count(*) from public.projects where org_id = p_org and not deleted and legacy_id not like 'c-%'),
    'documents', (select count(*) from public.documents where org_id = p_org and not deleted),
    'designs', (select count(*) from public.solar_designs where org_id = p_org and not deleted),
    'has_data', exists (select 1 from public.documents where org_id = p_org) or exists (select 1 from public.projects where org_id = p_org and legacy_id not like 'c-%')
                or exists (select 1 from public.solar_designs where org_id = p_org),
    'can_upload', private.has_perm(p_org, 'backup.restore'));
end $$;

revoke all on function public.sync_pull(uuid, bigint, int), public.sync_push(uuid, jsonb), public.peek_number(uuid, text),
                       public.list_number_seqs(uuid), public.set_number_start(uuid, text, int), public.org_data_status(uuid) from public, anon;
grant execute on function public.sync_pull(uuid, bigint, int), public.sync_push(uuid, jsonb), public.peek_number(uuid, text),
                          public.list_number_seqs(uuid), public.set_number_start(uuid, text, int), public.org_data_status(uuid) to authenticated;
revoke all on function private.push_one(uuid, jsonb), private.strip_costs(jsonb, boolean), private.bump_seq(uuid, text, text) from public, anon, authenticated;

-- قائمة المشاريع في الإدارة: بدون المحذوفة، مع الاسم الحالي
create or replace function public.admin_list_projects(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.need(p_org, 'users.view');
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'status',status,'place',place) order by name)
                   from public.projects where org_id = p_org and status <> 'archived' and not deleted), '[]');
end $$;

create or replace function public.create_project_basic(p_org uuid, p_name text, p_legacy_id text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  perform private.need(p_org, 'projects.create');
  insert into public.projects(org_id, name, legacy_id, created_ms, created_by, updated_by)
  values (p_org, left(trim(p_name),200), coalesce(nullif(p_legacy_id,''), 'c-' || gen_random_uuid()::text), (extract(epoch from now())*1000)::bigint, auth.uid(), auth.uid())
  returning id into pid;
  insert into public.project_finance(project_id, org_id, updated_by) values (pid, p_org, auth.uid()) on conflict do nothing;
  insert into public.project_members(project_id, user_id, project_role, added_by) values (pid, auth.uid(), 'manager', auth.uid()) on conflict do nothing;
  perform private.audit(p_org, 'project.create', 'project', pid::text, pid, null, jsonb_build_object('name', p_name));
  perform private.notify_perm(p_org, 'projects.view_all', 'project_created', 'مشروع جديد', trim(p_name), jsonb_build_object('project_id', pid));
  return jsonb_build_object('ok', true, 'id', pid);
end $$;

notify pgrst, 'reload schema';

-- ===================== migrations/20261218140000_v2_claims.sql =====================
-- UniPower 2.2 — المطالبات المالية + سجل الأجهزة والكفالات
-- المطالبة: body (غير مالي: الزبون، المشروع، المراجع، ملحق الأجهزة، الشروط، التوقيع)
--           fin  (مالي: البنود، الخصم، الضريبة، نوع المطالبة، شروط الدفع) — يُقفل بعد الاعتماد
--           col  (التحصيل: الشيكات، الأقساط، دفعات المطالبة المستقلة) — يبقى قابلاً للتحديث بعد الإصدار
--           snapshot: نسخة ثابتة لحظة الاعتماد (لا تتغير بتغيّر المشروع أو الأصناف)
-- الدفعات المرتبطة بمشروع تُسجّل في جدول payments نفسه (extra.claim) = حركة مالية واحدة.
-- آمن لإعادة التشغيل.

-- ===================== الصلاحيات =====================
insert into public.permissions(key, grp, name_ar, sort) values
 ('claims.view','المطالبات المالية','مشاهدة المطالبات',300),
 ('claims.view_all','المطالبات المالية','مشاهدة كل المطالبات',301),
 ('claims.view_financial','المطالبات المالية','مشاهدة مبالغ المطالبات',302),
 ('claims.view_independent','المطالبات المالية','مشاهدة المطالبات المستقلة',303),
 ('claims.create','المطالبات المالية','إنشاء مطالبة',304),
 ('claims.create_independent','المطالبات المالية','إنشاء مطالبة مستقلة',305),
 ('claims.edit','المطالبات المالية','تعديل المسودات',306),
 ('claims.edit_amounts','المطالبات المالية','تعديل المبالغ والبنود',307),
 ('claims.edit_discounts','المطالبات المالية','تعديل الخصومات',308),
 ('claims.edit_payment_terms','المطالبات المالية','تعديل شروط الدفع',309),
 ('claims.submit','المطالبات المالية','إرسال للاعتماد',310),
 ('claims.review','المطالبات المالية','مراجعة المطالبات',311),
 ('claims.approve','المطالبات المالية','اعتماد المطالبات',312),
 ('claims.return','المطالبات المالية','إعادة للتعديل',313),
 ('claims.issue','المطالبات المالية','الإصدار الرسمي',314),
 ('claims.cancel','المطالبات المالية','إلغاء مطالبة',315),
 ('claims.revise','المطالبات المالية','إنشاء مراجعة لمطالبة صادرة',316),
 ('claims.archive','المطالبات المالية','أرشفة',317),
 ('claims.delete_draft','المطالبات المالية','حذف مسودة',318),
 ('claims.export','المطالبات المالية','تصدير PDF',319),
 ('claims.print','المطالبات المالية','طباعة',320),
 ('claims.share','المطالبات المالية','مشاركة',321),
 ('claims.manage_numbering','المطالبات المالية','التحكم في الترقيم',322),
 ('claims.apply_stamp','المطالبات المالية','وضع ختم الشركة',323),
 ('claims.sign','المطالبات المالية','التوقيع كمفوّض',324),
 ('claims.link_project','المطالبات المالية','ربط بمشروع',325),
 ('claims.update_project_value','المطالبات المالية','تعديل قيمة المشروع من مطالبة',326),
 ('claims.record_payment','المطالبات المالية','تسجيل تحصيل',327),
 ('claims.manage_cheques','المطالبات المالية','إدارة الشيكات والأقساط',328),
 ('claims.view_audit','المطالبات المالية','سجل نشاطات المطالبات',329),
 ('equipment.view','الأجهزة','مشاهدة الأجهزة',340),
 ('equipment.create','الأجهزة','إضافة أجهزة',341),
 ('equipment.edit','الأجهزة','تعديل الأجهزة',342),
 ('equipment.manage_serials','الأجهزة','إدخال الأرقام التسلسلية',343),
 ('equipment.upload_images','الأجهزة','رفع صور الأجهزة',344),
 ('warranties.view','الكفالات','مشاهدة الكفالات',350),
 ('warranties.create','الكفالات','إضافة كفالة',351),
 ('warranties.edit','الكفالات','تعديل الكفالات',352),
 ('warranties.approve','الكفالات','اعتماد الكفالات',353),
 ('warranties.export','الكفالات','تصدير الكفالات',354)
on conflict (key) do update set grp = excluded.grp, name_ar = excluded.name_ar, sort = excluded.sort;

insert into public.role_permissions(role, perm)
select r, p from (values
 -- المسؤول: إدارة المطالبات ضمن التفويض؛ الاعتماد والإصدار والإلغاء تُمنح له صراحةً
 ('ADMIN','claims.view'),('ADMIN','claims.view_all'),('ADMIN','claims.view_financial'),('ADMIN','claims.view_independent'),
 ('ADMIN','claims.create'),('ADMIN','claims.create_independent'),('ADMIN','claims.edit'),('ADMIN','claims.edit_amounts'),
 ('ADMIN','claims.edit_discounts'),('ADMIN','claims.edit_payment_terms'),('ADMIN','claims.submit'),('ADMIN','claims.review'),
 ('ADMIN','claims.return'),('ADMIN','claims.archive'),('ADMIN','claims.delete_draft'),('ADMIN','claims.export'),('ADMIN','claims.print'),
 ('ADMIN','claims.share'),('ADMIN','claims.link_project'),('ADMIN','claims.record_payment'),('ADMIN','claims.manage_cheques'),('ADMIN','claims.view_audit'),
 ('ADMIN','equipment.view'),('ADMIN','equipment.create'),('ADMIN','equipment.edit'),('ADMIN','equipment.manage_serials'),('ADMIN','equipment.upload_images'),
 ('ADMIN','warranties.view'),('ADMIN','warranties.create'),('ADMIN','warranties.edit'),('ADMIN','warranties.approve'),('ADMIN','warranties.export'),
 -- المدير: مطالبات مشاريعه، بدون اعتماد نهائي
 ('MANAGER','claims.view'),('MANAGER','claims.view_financial'),('MANAGER','claims.create'),('MANAGER','claims.edit'),('MANAGER','claims.edit_amounts'),
 ('MANAGER','claims.edit_payment_terms'),('MANAGER','claims.submit'),('MANAGER','claims.review'),('MANAGER','claims.print'),('MANAGER','claims.link_project'),
 ('MANAGER','equipment.view'),('MANAGER','equipment.create'),('MANAGER','equipment.edit'),('MANAGER','equipment.manage_serials'),
 ('MANAGER','warranties.view'),('MANAGER','warranties.create'),('MANAGER','warranties.edit'),
 -- المحاسب
 ('ACCOUNTANT','claims.view'),('ACCOUNTANT','claims.view_all'),('ACCOUNTANT','claims.view_financial'),('ACCOUNTANT','claims.view_independent'),
 ('ACCOUNTANT','claims.create'),('ACCOUNTANT','claims.create_independent'),('ACCOUNTANT','claims.edit'),('ACCOUNTANT','claims.edit_amounts'),
 ('ACCOUNTANT','claims.edit_discounts'),('ACCOUNTANT','claims.edit_payment_terms'),('ACCOUNTANT','claims.submit'),('ACCOUNTANT','claims.print'),
 ('ACCOUNTANT','claims.export'),('ACCOUNTANT','claims.record_payment'),('ACCOUNTANT','claims.manage_cheques'),('ACCOUNTANT','claims.link_project'),
 ('ACCOUNTANT','equipment.view'),('ACCOUNTANT','warranties.view'),
 -- المهندس: الأجهزة والأرقام التسلسلية والكفالات الفنية، بدون مبالغ
 ('ENGINEER','claims.view'),('ENGINEER','claims.edit'),
 ('ENGINEER','equipment.view'),('ENGINEER','equipment.create'),('ENGINEER','equipment.edit'),('ENGINEER','equipment.manage_serials'),('ENGINEER','equipment.upload_images'),
 ('ENGINEER','warranties.view'),('ENGINEER','warranties.create'),('ENGINEER','warranties.edit'),
 -- الفني
 ('TECHNICIAN','equipment.view'),('TECHNICIAN','equipment.manage_serials'),('TECHNICIAN','equipment.upload_images'),('TECHNICIAN','warranties.view'),
 -- المشاهد
 ('VIEWER','claims.view'),('VIEWER','equipment.view'),('VIEWER','warranties.view')
) v(r, p)
on conflict do nothing;

-- ===================== الجداول =====================
create table if not exists public.claims (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  key          text not null,
  project_id   uuid references public.projects(id) on delete set null,
  number       int,
  status       text not null default 'draft' check (status in ('draft','pending','returned','approved','issued','cancelled','superseded','archived')),
  revision     int not null default 1,
  revision_of  text,
  body         jsonb not null default '{}',
  fin          jsonb not null default '{}',
  col          jsonb not null default '{}',
  snapshot     jsonb,
  created_by   uuid references auth.users(id),
  approved_by  uuid references auth.users(id),
  approved_at  timestamptz,
  issued_by    uuid references auth.users(id),
  issued_at    timestamptz,
  reason       text,
  rev          int not null default 1,
  deleted      boolean not null default false,
  seq          bigint not null default nextval('public.sync_seq'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users(id),
  unique (org_id, key)
);
create unique index if not exists claims_number on public.claims(org_id, number) where number is not null;
create index if not exists claims_seq on public.claims(org_id, seq);
create index if not exists claims_project on public.claims(project_id);
drop trigger if exists claims_seq on public.claims;
create trigger claims_seq before insert or update on public.claims for each row execute function private.touch_seq();

create table if not exists public.equipment (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  key          text not null,
  project_id   uuid references public.projects(id) on delete set null,
  serial       text,
  active       boolean not null default true,
  body         jsonb not null default '{}',
  rev          int not null default 1,
  deleted      boolean not null default false,
  seq          bigint not null default nextval('public.sync_seq'),
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users(id),
  unique (org_id, key)
);
create index if not exists equipment_seq on public.equipment(org_id, seq);
create index if not exists equipment_serial on public.equipment(org_id, lower(serial)) where serial is not null and serial <> '';
drop trigger if exists equipment_seq on public.equipment;
create trigger equipment_seq before insert or update on public.equipment for each row execute function private.touch_seq();

do $$ begin
  alter table public.org_docs drop constraint if exists org_docs_key_check;
  alter table public.org_docs add constraint org_docs_key_check check (key in ('catalog','stamp','solar_settings','solar_templates','project_defs','claims_settings'));
end $$;

alter table public.claims enable row level security;  revoke all on public.claims from anon, authenticated;
alter table public.equipment enable row level security; revoke all on public.equipment from anon, authenticated;

-- ===================== أدوات =====================
create or replace function private.claim_perms(p_org uuid, p_project uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select private.perms_for(p_org, p_project);
$$;

-- هل يرى المستخدم هذه المطالبة؟ (مشروع ظاهر له + claims.view، أو مستقلة + view_independent؛ ومطالبات غيره تحتاج view_all أو أن يكون منشئها/المشروع مكلّف به)
create or replace function private.claim_visible(p_org uuid, p_project uuid, p_creator uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare pr text[] := private.claim_perms(p_org, p_project);
begin
  if not ('claims.view' = any(pr)) then return false; end if;
  if p_project is null then return 'claims.view_independent' = any(pr) or p_creator = auth.uid(); end if;
  return true;  -- project_perms ترجع {} إذا لم يكن المشروع ظاهراً له
end $$;

create or replace function private.claim_row(c public.claims, show_fin boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('t','clm','key',c.key,'rev',c.rev,'del',c.deleted,
    'data', case when c.deleted then null else jsonb_build_object(
      'project',(select legacy_id from public.projects where id = c.project_id),'number',c.number,'status',c.status,'revision',c.revision,'revOf',c.revision_of,
      'body',c.body,'fin',case when show_fin then c.fin else null end,'col',case when show_fin then c.col else null end,
      'snapshot',case when c.snapshot is null then null when show_fin then c.snapshot else c.snapshot - 'fin' - 'col' end,
      'createdBy',c.created_by,'approvedBy',c.approved_by,'approvedAt',c.approved_at,'issuedAt',c.issued_at,'reason',c.reason,
      'createdByName',(select full_name from public.profiles where id = c.created_by),
      'approvedByName',(select full_name from public.profiles where id = c.approved_by),
      'hasFin', show_fin) end);
$$;

-- ===================== السحب =====================
create or replace function public.claims_pull(p_org uuid, p_since bigint default 0, p_limit int default 500) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_member uuid; v_perms text[]; v_rows jsonb; v_max bigint; v_more boolean; v_vis text; v_lim int := least(greatest(coalesce(p_limit,500),1),2000);
begin
  select id into v_member from public.organization_members where org_id = p_org and user_id = auth.uid() and status = 'active';
  if v_member is null then perform private.err('not_member','لست عضواً نشطاً في هذه الشركة'); end if;
  v_perms := private.member_perms(v_member);
  v_vis := md5(array_to_string(v_perms, ',') || '#' || coalesce((select string_agg(project_id::text, ',' order by project_id) from public.project_members where user_id = auth.uid()), ''));
  with r as (
    select c.seq, private.claim_row(c, 'claims.view_financial' = any(private.claim_perms(p_org, c.project_id))) as row
      from public.claims c
     where c.org_id = p_org and c.seq > p_since and private.claim_visible(p_org, c.project_id, c.created_by)
    union all
    select e.seq, jsonb_build_object('t','eqp','key',e.key,'rev',e.rev,'del',e.deleted,
      'data', case when e.deleted then null else jsonb_build_object('project',(select legacy_id from public.projects where id = e.project_id),'serial',e.serial,'active',e.active,'body',e.body) end)
      from public.equipment e
     where e.org_id = p_org and e.seq > p_since and 'equipment.view' = any(private.perms_for(p_org, e.project_id))
       and (e.project_id is not null or 'projects.view_all' = any(v_perms) or e.created_by = auth.uid())
    union all
    select o.seq, jsonb_build_object('t','org','key',o.key,'rev',o.rev,'del',false,'data',o.body)
      from public.org_docs o where o.org_id = p_org and o.key = 'claims_settings' and o.seq > p_since
       and ('claims.view' = any(v_perms) or 'equipment.view' = any(v_perms))
  ), lim as (select seq, row from r order by seq limit v_lim + 1)
  select coalesce(jsonb_agg(row order by seq) filter (where rn <= v_lim), '[]'::jsonb), max(seq) filter (where rn <= v_lim), count(*) > v_lim
    into v_rows, v_max, v_more
    from (select seq, row, row_number() over (order by seq) rn from lim) z;
  return jsonb_build_object('rows', v_rows, 'next', coalesce(v_max, p_since), 'more', coalesce(v_more,false), 'vis', v_vis);
end $$;

-- ===================== الرفع =====================
-- الانتقالات المسموحة: draft→pending (submit) · pending→approved (approve) · pending→returned (return) · returned/pending→draft (edit)
--                     approved→issued (issue + رقم رسمي) · issued/approved→cancelled (cancel) · issued→superseded (عند إصدار مراجعة) · *→archived (archive)
create or replace function private.push_claim(p_org uuid, op jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k text := op->>'key'; brev int := coalesce((op->>'base_rev')::int, 0); del boolean := coalesce((op->>'del')::boolean, false);
  d jsonb := coalesce(op->'data', '{}'::jsonb); v_uid uuid := auth.uid(); c public.claims%rowtype; v_pid uuid; pr text[];
  st_old text; st_new text; v_no int; v_new_rev int; fin_changed boolean; body_changed boolean; col_changed boolean; locked boolean; locked_sig boolean := false;
  ann_old jsonb; ann_new jsonb; hdr_changed boolean; v_creator uuid;
begin
  select * into c from public.claims where org_id = p_org and key = k for update;
  v_pid := case when nullif(d->>'project','') is not null then private.project_by_key(p_org, d->>'project') else null end;
  if nullif(d->>'project','') is not null and v_pid is null then return private.op_result('error', jsonb_build_object('msg','المشروع غير موجود على السحابة بعد')); end if;

  if c.id is null then
    if del then return private.op_result('ok', jsonb_build_object('rev',0)); end if;
    pr := private.claim_perms(p_org, v_pid);
    if v_pid is null and not ('claims.create_independent' = any(pr)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية إنشاء مطالبة مستقلة')); end if;
    if v_pid is not null and not ('claims.create' = any(pr)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية إنشاء مطالبة لهذا المشروع')); end if;
    if coalesce(d->>'status','draft') <> 'draft' then return private.op_result('denied', jsonb_build_object('msg','المطالبة الجديدة تبدأ مسودة')); end if;
    if d->'fin' is not null and d->'fin' <> '{}'::jsonb and not ('claims.view_financial' = any(pr)) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية مبالغ المطالبات')); end if;
    insert into public.claims(org_id, key, project_id, status, revision, revision_of, body, fin, col, created_by, updated_by)
    values (p_org, k, v_pid, 'draft', coalesce((d->>'revision')::int,1), nullif(d->>'revOf',''), coalesce(d->'body','{}'), coalesce(d->'fin','{}'), coalesce(d->'col','{}'), v_uid, v_uid)
    returning * into c;
    perform private.audit(p_org, 'claim.create', 'claim', k, v_pid, null, jsonb_build_object('revision', c.revision, 'revOf', c.revision_of));
    return private.op_result('ok', jsonb_build_object('rev', 1));
  end if;

  pr := private.claim_perms(p_org, coalesce(c.project_id, v_pid));
  if not private.claim_visible(p_org, c.project_id, c.created_by) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية على هذه المطالبة')); end if;
  if c.rev <> brev then
    return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', c.rev, 'del', c.deleted, 'data', private.claim_row(c, 'claims.view_financial' = any(pr))->'data')));
  end if;

  if del then
    if c.status <> 'draft' or c.number is not null then return private.op_result('denied', jsonb_build_object('msg','لا تُحذف إلا المسودات — المطالبة الصادرة تُلغى أو تُستبدل')); end if;
    if not ('claims.delete_draft' = any(pr)) and c.created_by <> v_uid then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية حذف المسودات')); end if;
    update public.claims set deleted = true, rev = rev + 1, updated_by = v_uid where id = c.id returning rev into v_new_rev;
    perform private.audit(p_org, 'claim.delete_draft', 'claim', k, c.project_id, null, null);
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev));
  end if;

  st_old := c.status; st_new := coalesce(nullif(d->>'status',''), st_old);
  -- من لا يملك مشاهدة المبالغ لا يرسلها (الخادم يبقي الموجود)
  if not ('claims.view_financial' = any(pr)) then d := d - 'fin' - 'col'; end if;
  fin_changed := d ? 'fin' and d->'fin' is distinct from c.fin;
  col_changed := d ? 'col' and d->'col' is distinct from c.col;
  ann_old := c.body->'annex'; ann_new := d->'body'->'annex';
  body_changed := d ? 'body' and d->'body' is distinct from c.body;
  hdr_changed := body_changed and (coalesce(d->'body','{}') - 'annex') is distinct from (c.body - 'annex');
  locked := st_old not in ('draft','returned');

  -- تعديل المحتوى: فقط في المسودة/المعادة (بعد الاعتماد يلزم Revision)
  -- بعد الاعتماد يُسمح فقط بالتواقيع والنسخ الموقّعة وخيارات الطباعة وربط المطالبة المستقلة بمشروع
  if locked and body_changed and (coalesce(d->'body','{}') - 'sig' - 'signedCopies' - 'print') = (c.body - 'sig' - 'signedCopies' - 'print') then
    if (d->'body'->'sig'->>'company') is distinct from (c.body->'sig'->>'company') and not ('claims.sign' = any(pr)) then
      return private.op_result('denied', jsonb_build_object('msg','توقيع الشركة يحتاج صلاحية «التوقيع»')); end if;
    body_changed := false; hdr_changed := false; locked_sig := true;
  end if;
  if (fin_changed or body_changed) and locked and st_new = st_old then
    return private.op_result('denied', jsonb_build_object('msg','المطالبة معتمدة/صادرة — التعديل يحتاج «مراجعة جديدة»'));
  end if;
  if hdr_changed and not ('claims.edit' = any(pr)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل المطالبات')); end if;
  if body_changed and not hdr_changed and ann_new is distinct from ann_old
     and not ('claims.edit' = any(pr) or 'equipment.manage_serials' = any(pr)) then
    return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل ملحق الأجهزة')); end if;
  if fin_changed then
    if not ('claims.edit_amounts' = any(pr) or 'claims.edit_discounts' = any(pr) or 'claims.edit_payment_terms' = any(pr)) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل مبالغ المطالبة')); end if;
    if (c.fin->'items') is distinct from (d->'fin'->'items') and not ('claims.edit_amounts' = any(pr)) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل البنود والمبالغ')); end if;
    if (c.fin->'disc') is distinct from (d->'fin'->'disc') and not ('claims.edit_discounts' = any(pr)) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل الخصومات')); end if;
    if (c.fin->'terms') is distinct from (d->'fin'->'terms') and not ('claims.edit_payment_terms' = any(pr)) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل شروط الدفع')); end if;
  end if;
  if col_changed then
    if st_old in ('cancelled','superseded') then return private.op_result('denied', jsonb_build_object('msg','المطالبة ملغاة/مستبدلة')); end if;
    if not ('claims.manage_cheques' = any(pr) or 'claims.record_payment' = any(pr)) then
      return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية الشيكات والتحصيل')); end if;
  end if;
  if v_pid is distinct from c.project_id then
    if locked and c.project_id is not null then return private.op_result('denied', jsonb_build_object('msg','المطالبة المعتمدة مرتبطة بمشروع — لا يُغيَّر المشروع إلا بمراجعة جديدة')); end if;
    if not ('claims.link_project' = any(pr)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية ربط المطالبة بمشروع')); end if;
    if v_pid is not null and private.project_perms(v_pid) = '{}' then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية على المشروع المختار')); end if;
  end if;

  -- الانتقال بين الحالات
  if st_new <> st_old then
    if not ((st_old in ('draft','returned') and st_new = 'pending' and 'claims.submit' = any(pr))
         or (st_old in ('pending','returned') and st_new = 'draft' and 'claims.edit' = any(pr))
         or (st_old = 'pending' and st_new = 'approved' and 'claims.approve' = any(pr))
         or (st_old = 'pending' and st_new = 'returned' and 'claims.return' = any(pr))
         or (st_old = 'approved' and st_new = 'issued' and 'claims.issue' = any(pr))
         or (st_old in ('approved','issued') and st_new = 'cancelled' and 'claims.cancel' = any(pr))
         or (st_old = 'issued' and st_new = 'superseded' and 'claims.revise' = any(pr))
         or (st_new = 'archived' and st_old in ('issued','cancelled','superseded') and 'claims.archive' = any(pr))) then
      return private.op_result('denied', jsonb_build_object('msg','انتقال غير مسموح: ' || st_old || ' ← ' || st_new));
    end if;
    -- لا يعتمد منشئ المطالبة مطالبته بنفسه (إلا المالك)
    if st_new = 'approved' and c.created_by = v_uid and not exists (select 1 from public.organization_members where org_id = p_org and user_id = v_uid and role = 'OWNER' and status = 'active') then
      return private.op_result('denied', jsonb_build_object('msg','لا يمكنك اعتماد مطالبة أنشأتها بنفسك'));
    end if;
    if st_new in ('cancelled','returned') and nullif(trim(coalesce(d->>'reason','')),'') is null then
      return private.op_result('denied', jsonb_build_object('msg','يلزم ذكر السبب'));
    end if;
  end if;

  update public.claims set
    project_id = v_pid,
    body = case when d ? 'body' then coalesce(d->'body','{}') else body end,
    fin  = case when d ? 'fin'  then coalesce(d->'fin','{}')  else fin end,
    col  = case when d ? 'col'  then coalesce(d->'col','{}')  else col end,
    status = st_new,
    reason = case when st_new <> st_old then nullif(d->>'reason','') else reason end,
    approved_by = case when st_new = 'approved' and st_old <> 'approved' then v_uid when st_new in ('draft','returned') then null else approved_by end,
    approved_at = case when st_new = 'approved' and st_old <> 'approved' then now() when st_new in ('draft','returned') then null else approved_at end,
    snapshot = case when st_new = 'approved' and st_old <> 'approved'
                    then jsonb_build_object('body', case when d ? 'body' then d->'body' else body end, 'fin', case when d ? 'fin' then d->'fin' else fin end,
                                            'project', (select legacy_id from public.projects where id = v_pid), 'at', now())
                    when st_new in ('draft','returned') then null else snapshot end,
    rev = rev + 1, updated_by = v_uid
  where id = c.id returning * into c;

  if st_new = 'issued' and st_old <> 'issued' then
    perform pg_advisory_xact_lock(hashtext(p_org::text || ':CLM'));
    v_no := greatest(coalesce((select last from public.number_seqs where org_id = p_org and prefix = 'CLM'), 0),
                     coalesce((select max(number) from public.claims where org_id = p_org), 0)) + 1;
    insert into public.number_seqs(org_id, prefix, last) values (p_org, 'CLM', v_no) on conflict (org_id, prefix) do update set last = excluded.last;
    update public.claims set number = v_no, issued_by = v_uid, issued_at = now(),
           snapshot = coalesce(snapshot, '{}'::jsonb) || jsonb_build_object('number', v_no, 'issued_at', now())
     where id = c.id returning * into c;
  end if;

  if st_new <> st_old then
    perform private.audit(p_org, 'claim.' || st_new, 'claim', coalesce(c.number::text, k), c.project_id,
                          jsonb_build_object('status', st_old), jsonb_build_object('status', st_new, 'number', c.number, 'reason', d->>'reason'));
    if st_new = 'pending' then
      perform private.notify_perm(p_org, 'claims.approve', 'claim_pending', 'مطالبة بانتظار الاعتماد', coalesce(d->'body'->'customer'->>'name', c.body->'customer'->>'name', ''), jsonb_build_object('claim', k));
    elsif st_new in ('approved','returned','issued') then
      perform private.notify(p_org, c.created_by, 'claim_' || st_new,
        case st_new when 'approved' then 'تم اعتماد المطالبة' when 'returned' then 'أُعيدت المطالبة للتعديل' else 'صدرت المطالبة رقم ' || c.number end,
        coalesce(d->>'reason', c.body->'customer'->>'name', ''), jsonb_build_object('claim', k));
    end if;
  elsif fin_changed or body_changed then
    perform private.audit(p_org, 'claim.edit', 'claim', k, c.project_id, null, null);
  end if;
  if col_changed then
    perform private.audit(p_org, 'claim.collection', 'claim', coalesce(c.number::text, k), c.project_id, c.col, d->'col');
  end if;
  return private.op_result('ok', jsonb_build_object('rev', c.rev, 'number', c.number, 'cstatus', c.status));
end $$;

create or replace function private.push_equipment(p_org uuid, op jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k text := op->>'key'; brev int := coalesce((op->>'base_rev')::int, 0); del boolean := coalesce((op->>'del')::boolean, false);
  d jsonb := coalesce(op->'data', '{}'::jsonb); v_uid uuid := auth.uid(); e public.equipment%rowtype; v_pid uuid; pr text[]; v_serial text; dup record; v_new_rev int;
begin
  select * into e from public.equipment where org_id = p_org and key = k for update;
  v_pid := case when nullif(d->>'project','') is not null then private.project_by_key(p_org, d->>'project') else null end;
  pr := private.perms_for(p_org, coalesce(e.project_id, v_pid));
  if not ('equipment.view' = any(pr)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية الأجهزة')); end if;
  if e.id is not null and e.rev <> brev then
    return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', e.rev, 'del', e.deleted,
      'data', case when e.deleted then null else jsonb_build_object('project',(select legacy_id from public.projects where id = e.project_id),'serial',e.serial,'active',e.active,'body',e.body) end)));
  end if;
  if del then
    if e.id is null then return private.op_result('ok', jsonb_build_object('rev',0)); end if;
    if not ('equipment.edit' = any(pr)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية حذف الأجهزة')); end if;
    update public.equipment set deleted = true, active = false, rev = rev + 1, updated_by = v_uid where id = e.id returning rev into v_new_rev;
    return private.op_result('ok', jsonb_build_object('rev', v_new_rev));
  end if;
  v_serial := nullif(trim(coalesce(d->>'serial','')), '');
  -- الأرقام التسلسلية: نص كما هو (لا تفقد الأصفار)، ولا يكون الجهاز نفسه نشطاً في مشروعين
  if v_serial is not null and coalesce((d->>'active')::boolean, true) then
    select q.key, p.name into dup from public.equipment q left join public.projects p on p.id = q.project_id
     where q.org_id = p_org and lower(q.serial) = lower(v_serial) and q.active and not q.deleted and q.key <> k
       and q.project_id is distinct from v_pid limit 1;
    if dup.key is not null then
      return private.op_result('denied', jsonb_build_object('msg','الرقم التسلسلي ' || v_serial || ' مسجّل كتركيب نشط في مشروع آخر (' || coalesce(dup.name,'—') || ') — يلزم نقل موثّق'));
    end if;
  end if;
  if e.id is null then
    if not ('equipment.create' = any(pr) or 'equipment.manage_serials' = any(pr)) then return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية إضافة أجهزة')); end if;
    insert into public.equipment(org_id, key, project_id, serial, active, body, created_by, updated_by)
    values (p_org, k, v_pid, v_serial, coalesce((d->>'active')::boolean, true), coalesce(d->'body','{}'), v_uid, v_uid);
    return private.op_result('ok', jsonb_build_object('rev', 1));
  end if;
  -- تعديل الرقم التسلسلي فقط يكفيه manage_serials؛ غير ذلك يحتاج equipment.edit؛ الكفالات تحتاج warranties.edit
  if ((coalesce(d->'body','{}') - 'warranties' - 'serials' - 'images' - 'installDate') is distinct from (e.body - 'warranties' - 'serials' - 'images' - 'installDate') or v_pid is distinct from e.project_id)
     and not ('equipment.edit' = any(pr)) then
    return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل بيانات الجهاز')); end if;
  if (d->'body'->'warranties') is distinct from (e.body->'warranties') and not ('warranties.edit' = any(pr) or 'warranties.create' = any(pr)) then
    return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية تعديل الكفالات')); end if;
  if v_serial is distinct from e.serial and not ('equipment.manage_serials' = any(pr) or 'equipment.edit' = any(pr)) then
    return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية الأرقام التسلسلية')); end if;
  if v_pid is distinct from e.project_id and e.project_id is not null then
    perform private.audit(p_org, 'equipment.transfer', 'equipment', k, v_pid, jsonb_build_object('project', e.project_id, 'serial', e.serial), jsonb_build_object('project', v_pid, 'note', d->'body'->>'transferNote'));
  end if;
  update public.equipment set project_id = v_pid, serial = v_serial, active = coalesce((d->>'active')::boolean, true), body = coalesce(d->'body','{}'),
         rev = rev + 1, updated_by = v_uid where id = e.id returning rev into v_new_rev;
  return private.op_result('ok', jsonb_build_object('rev', v_new_rev));
end $$;

create or replace function private.push_claims_settings(p_org uuid, op jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare brev int := coalesce((op->>'base_rev')::int, 0); o public.org_docs%rowtype; v_new_rev int;
begin
  if not (private.has_perm(p_org, 'claims.manage_numbering') or private.has_perm(p_org, 'settings.manage')) then
    return private.op_result('denied', jsonb_build_object('msg','لا تملك صلاحية إعدادات المطالبات')); end if;
  select * into o from public.org_docs where org_id = p_org and key = 'claims_settings' for update;
  if o.key is not null and o.rev <> brev then
    return private.op_result('conflict', jsonb_build_object('server', jsonb_build_object('rev', o.rev, 'del', false, 'data', o.body))); end if;
  if o.key is null then insert into public.org_docs(org_id, key, body, updated_by) values (p_org, 'claims_settings', op->'data', auth.uid()); v_new_rev := 1;
  else update public.org_docs set body = op->'data', rev = rev + 1, updated_by = auth.uid() where org_id = p_org and key = 'claims_settings' returning rev into v_new_rev; end if;
  perform private.audit(p_org, 'settings.claims', 'org', 'claims_settings', null, null, null);
  return private.op_result('ok', jsonb_build_object('rev', v_new_rev));
end $$;

-- sync_push: نفس المنطق السابق + توجيه المطالبات والأجهزة
create or replace function public.sync_push(p_org uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare op jsonb; res jsonb := '[]'::jsonb; r jsonb; v_id uuid; v_old jsonb;
begin
  if not private.is_active_member(p_org) then perform private.err('not_member','لست عضواً نشطاً في هذه الشركة'); end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 200 then perform private.err('bad_request','دفعة عمليات غير صالحة'); end if;
  for op in select * from jsonb_array_elements(p_ops) loop
    v_id := nullif(op->>'op_id','')::uuid;
    if v_id is null then res := res || jsonb_build_array(private.op_result('error', jsonb_build_object('msg','op_id مطلوب'))); continue; end if;
    select result into v_old from public.sync_ops where op_id = v_id;
    if v_old is not null then res := res || jsonb_build_array(v_old || jsonb_build_object('replay', true)); continue; end if;
    begin
      r := case when op->>'t' = 'clm' then private.push_claim(p_org, op)
                when op->>'t' = 'eqp' then private.push_equipment(p_org, op)
                when op->>'t' = 'org' and op->>'key' = 'claims_settings' then private.push_claims_settings(p_org, op)
                else private.push_one(p_org, op) end;
    exception when others then
      r := private.op_result('error', jsonb_build_object('msg', sqlerrm));
    end;
    if r->>'status' = 'ok' then
      insert into public.sync_ops(op_id, org_id, user_id, result) values (v_id, p_org, auth.uid(), r) on conflict (op_id) do nothing;
    end if;
    res := res || jsonb_build_array(r);
  end loop;
  return res;
end $$;

-- ترقيم المطالبات: آخر رقم مستعمل قبل بدء النظام — بتأكيد كلمة المرور (دخول حديث)
create or replace function public.claim_numbering(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.is_active_member(p_org) then perform private.err('not_member','لست عضواً نشطاً'); end if;
  return jsonb_build_object('last', coalesce((select last from public.number_seqs where org_id = p_org and prefix = 'CLM'), 0),
                            'max_used', coalesce((select max(number) from public.claims where org_id = p_org), 0),
                            'configured', exists (select 1 from public.number_seqs where org_id = p_org and prefix = 'CLM'));
end $$;

create or replace function public.set_claim_number_start(p_org uuid, p_last int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_max int; v_old int;
begin
  perform private.need(p_org, 'claims.manage_numbering');
  if not private.recent_auth(10) then perform private.err('reauth','أعد إدخال كلمة المرور لتأكيد الترقيم'); end if;
  if p_last is null or p_last < 0 then perform private.err('bad_request','رقم غير صالح'); end if;
  select max(number) into v_max from public.claims where org_id = p_org;
  if p_last < coalesce(v_max,0) then perform private.err('below_used','لا يمكن أن يكون آخر رقم أقل من أعلى رقم صادر (' || v_max || ')'); end if;
  select last into v_old from public.number_seqs where org_id = p_org and prefix = 'CLM';
  insert into public.number_seqs(org_id, prefix, last) values (p_org, 'CLM', p_last) on conflict (org_id, prefix) do update set last = excluded.last;
  perform private.audit(p_org, 'claims.numbering', 'org', 'CLM', null, jsonb_build_object('last', v_old), jsonb_build_object('last', p_last));
  return jsonb_build_object('next', p_last + 1);
end $$;

-- بحث برقم تسلسلي في كل أجهزة الشركة (حسب الصلاحية)
create or replace function public.find_serial(p_org uuid, p_serial text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.has_perm(p_org, 'equipment.view') then perform private.err('forbidden','لا تملك صلاحية الأجهزة'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', e.key, 'serial', e.serial, 'active', e.active, 'project', p.legacy_id, 'projectName', p.name, 'body', e.body))
    from public.equipment e left join public.projects p on p.id = e.project_id
   where e.org_id = p_org and not e.deleted and e.serial ilike '%' || trim(p_serial) || '%'
     and 'equipment.view' = any(private.perms_for(p_org, e.project_id)) limit 50), '[]');
end $$;

revoke all on function public.claims_pull(uuid, bigint, int), public.claim_numbering(uuid), public.set_claim_number_start(uuid, int), public.find_serial(uuid, text) from public, anon;
grant execute on function public.claims_pull(uuid, bigint, int), public.claim_numbering(uuid), public.set_claim_number_start(uuid, int), public.find_serial(uuid, text) to authenticated;
revoke all on function private.push_claim(uuid, jsonb), private.push_equipment(uuid, jsonb), private.push_claims_settings(uuid, jsonb) from public, anon, authenticated;
notify pgrst, 'reload schema';
