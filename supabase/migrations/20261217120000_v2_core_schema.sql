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
