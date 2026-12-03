-- The authenticated Edge Function supplies the verified user and gateway IP.
-- Preserve history, previous addresses and the administrator's on/off choice.
create function public.remember_kit_activity_address(p_user_id uuid, p_ip inet)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_user_id is null or not coalesce(public.has_role(p_user_id, 'admin'), false) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_ip is null or masklen(p_ip) <> (case family(p_ip) when 4 then 32 else 128 end) then
    raise exception 'A single network address is required';
  end if;
  insert into public.kit_activity_preferences(user_id, hidden_ips)
    values (p_user_id, array[p_ip])
    on conflict (user_id) do update set hidden_ips = case
      when p_ip = any(kit_activity_preferences.hidden_ips) then kit_activity_preferences.hidden_ips
      else array_append(kit_activity_preferences.hidden_ips, p_ip) end;
  return true;
end;
$$;
revoke all on function public.remember_kit_activity_address(uuid,inet) from public,anon,authenticated;
grant execute on function public.remember_kit_activity_address(uuid,inet) to service_role;
