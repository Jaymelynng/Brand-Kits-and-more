-- The gallery owns logo identity, filename, URL, gym and filing category.
-- Link existing library mirrors by the original shared primary key; never by filename.
alter table public.gym_assets add column logo_id uuid unique references public.gym_logos(id) on delete cascade;
update public.gym_assets a set logo_id=l.id from public.gym_logos l where a.id=l.id;

create function public.sync_logo_library_mirror() returns trigger
language plpgsql security invoker set search_path=public as $$
declare asset uuid;
begin
  select id into asset from public.gym_assets where logo_id=new.id;
  if asset is null then return new; end if;
  update public.gym_assets set filename=new.filename,file_url=new.file_url where id=asset;
  if new.gym_id is not null then
    update public.gym_asset_assignments set gym_id=new.gym_id,file_url=new.file_url,is_main=coalesce(new.is_main_logo,false) where asset_id=asset;
    if not found then
      insert into public.gym_asset_assignments(asset_id,gym_id,file_url,is_main)
      values(asset,new.gym_id,new.file_url,coalesce(new.is_main_logo,false));
    end if;
  end if;
  return new;
end $$;
create trigger sync_logo_library_mirror after update of filename,file_url,gym_id,is_main_logo on public.gym_logos
for each row execute function public.sync_logo_library_mirror();

-- Bring only positively identified mirrors up to date, preserving the gallery choices.
update public.gym_logos l set filename=l.filename where exists(select from public.gym_assets a where a.logo_id=l.id);

-- An older already-open editor must not silently change the separate legacy copy.
create function public.guard_logo_library_mirror() returns trigger
language plpgsql security invoker set search_path=public as $$
declare linked uuid;
begin
  if pg_trigger_depth()>1 then return coalesce(new,old); end if;
  if tg_table_name='gym_assets' then
    linked=old.logo_id;
    if linked is not null and (tg_op='DELETE' or
      (new.filename,new.file_url,new.logo_id,new.asset_type_id,new.is_all_gyms,new.is_global)
      is distinct from (old.filename,old.file_url,old.logo_id,old.asset_type_id,old.is_all_gyms,old.is_global)) then
      raise exception 'This logo uses the shared logo editor. Refresh the page and edit it from its logo card.';
    end if;
  else
    select logo_id into linked from public.gym_assets where id=coalesce(new.asset_id,old.asset_id);
    if linked is not null then
      raise exception 'Move this logo using its logo editor. Refresh the page to load the connected editor.';
    end if;
  end if;
  return coalesce(new,old);
end $$;
create trigger guard_logo_library_asset before update or delete on public.gym_assets for each row execute function public.guard_logo_library_mirror();
create trigger guard_logo_library_assignment before insert or update or delete on public.gym_asset_assignments for each row execute function public.guard_logo_library_mirror();

create function public.save_logo_details(p_logo_id uuid,p_expected jsonb,p_filename text,p_file_url text,p_gym_id uuid)
returns public.gym_logos language plpgsql security invoker set search_path=public as $$
declare current_logo public.gym_logos;
begin
  if not coalesce(public.has_role(auth.uid(),'admin'),false) then raise exception 'Administrator access required' using errcode='42501'; end if;
  select * into current_logo from public.gym_logos where id=p_logo_id for update;
  if not found then raise exception 'This logo is unavailable. Refresh the gallery.'; end if;
  if jsonb_build_object('filename',current_logo.filename,'file_url',current_logo.file_url,'gym_id',current_logo.gym_id) is distinct from p_expected then
    raise exception 'This logo changed while you were editing. Reopen it to see the saved version.' using errcode='40001';
  end if;
  if coalesce(length(btrim(p_filename)),0) not between 1 and 500 then raise exception 'Enter a name between 1 and 500 characters.'; end if;
  if p_file_url is null or length(p_file_url)>4000 or not (p_file_url ~ '^https://[^[:space:]]+$' or p_file_url ~ '^/[^/[:space:]][^[:space:]]*$') then raise exception 'Use a secure image URL or a site asset path.'; end if;
  if not exists(select from public.gyms where id=p_gym_id) then raise exception 'Choose an existing gym.'; end if;
  if current_logo.is_main_logo and current_logo.gym_id is distinct from p_gym_id then raise exception 'Choose another display logo before transferring this one.'; end if;
  update public.gym_logos set filename=btrim(p_filename),file_url=p_file_url,gym_id=p_gym_id,
    sort_order=case when gym_id is distinct from p_gym_id then null else sort_order end
    where id=p_logo_id returning * into current_logo;
  return current_logo;
end $$;
revoke all on function public.save_logo_details(uuid,jsonb,text,text,uuid) from public,anon;
grant execute on function public.save_logo_details(uuid,jsonb,text,text,uuid) to authenticated;
revoke all on function public.sync_logo_library_mirror() from public,anon,authenticated;
revoke all on function public.guard_logo_library_mirror() from public,anon,authenticated;

-- Retiring a logo also removes its linked mirror from visitor library reads.
alter policy "Allow public read gym_assets" on public.gym_assets using
  (logo_id is null or exists(select from public.gym_logos l where l.id=logo_id));
alter policy "Allow public read gym_asset_assignments" on public.gym_asset_assignments using
  (exists(select from public.gym_assets a where a.id=asset_id));
