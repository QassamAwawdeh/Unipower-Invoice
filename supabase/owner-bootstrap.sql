-- UniPower 2.0 — إنشاء الشركة والمالكين الأوائل (مرة واحدة، من SQL Editor فقط)
-- قبل التشغيل: أنشئ المستخدمين من Authentication ← Users ← Add user مع تفعيل "Auto Confirm User"،
-- ثم عدّل الإيميلين في السطرين الأخيرين واضغط Run.
-- هذه الدالة غير متاحة من التطبيق إطلاقاً (مخطط private ولا صلاحية تنفيذ لأي دور تطبيق).

create or replace function private.bootstrap_owner(p_email text, p_org_name text default 'Unipower Renewable Energy') returns text
language plpgsql security definer set search_path = public, auth, extensions as $$
declare v_user uuid; v_org uuid; c text;
begin
  select id into v_user from auth.users where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null;
  if v_user is null then return 'لا يوجد مستخدم مؤكد بهذا الإيميل: '||p_email||' — أنشئه من Authentication ← Users مع Auto Confirm'; end if;
  select id into v_org from public.organizations order by created_at limit 1;
  if v_org is null then
    loop
      c := upper(substr(translate(encode(extensions.gen_random_bytes(9),'base64'),'+/=IO01l',''),1,8));
      exit when length(c) = 8;
    end loop;
    insert into public.organizations(name, join_code) values (p_org_name, c) returning id into v_org;
  end if;
  insert into public.profiles(id) values (v_user) on conflict do nothing;
  insert into public.organization_members(org_id, user_id, role, status, approved_at) values (v_org, v_user, 'OWNER', 'active', now())
  on conflict (org_id, user_id) do update set role = 'OWNER', status = 'active', status_reason = null, updated_at = now();
  insert into public.audit_logs(org_id, actor_id, action, entity_type, entity_id, new_value, device)
  values (v_org, null, 'owner.bootstrap', 'member', v_user::text, jsonb_build_object('email', lower(p_email)), 'SQL Editor');
  return 'تم: '||p_email||' مالك للشركة. رمز الانضمام للشركة: '||(select join_code from public.organizations where id = v_org);
end $$;
revoke all on function private.bootstrap_owner(text,text) from public, anon, authenticated;

-- ✏️ عدّل الإيميلات هنا:
select private.bootstrap_owner('qassam@example.com');
select private.bootstrap_owner('miqdad@example.com');
