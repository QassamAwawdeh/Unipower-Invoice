-- يوني بور 2.2 — تحديث قاعدة البيانات: المطالبات المالية والأجهزة والكفالات
-- يُشغَّل مرة واحدة في Supabase ← SQL Editor بعد تحديث 2.1 (المرحلة 2). آمن لإعادة التشغيل ولا يمس البيانات الموجودة.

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
