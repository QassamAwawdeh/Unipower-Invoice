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
