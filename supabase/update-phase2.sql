-- يوني بور 2.1 — تحديث قاعدة البيانات للمرحلة 2 (يُشغَّل مرة واحدة في SQL Editor، آمن لإعادة التشغيل)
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
