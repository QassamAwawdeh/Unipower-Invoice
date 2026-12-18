-- يوني بور 2.0.0-alpha.2 — تحديث: وضع المطوّر لقسام
-- شغّله مرة واحدة في SQL Editor بعد تعديل الإيميل في آخر سطر.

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

-- ✏️ ضع إيميل قسام (نفس الإيميل اللي بتدخل فيه على البرنامج):
select private.set_developer('qassam@example.com');
