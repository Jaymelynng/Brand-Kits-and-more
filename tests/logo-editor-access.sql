-- Maintenance connection only. Every fixture and edit rolls back.
begin;
select set_config('request.jwt.claim.sub',(select user_id::text from public.user_roles where role='admin' limit 1),true);
set local role authenticated;
do $$
declare l uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); g1 uuid; g2 uuid; type_id uuid; old_details jsonb; new_details jsonb; row_after public.gym_logos; n integer;
begin
  select id into g1 from public.gyms order by id limit 1;
  select id into g2 from public.gyms where id<>g1 order by id limit 1;
  select id into type_id from public.asset_types where slug='logo';
  insert into public.gym_logos(id,gym_id,filename,file_url,variant) values(l,g1,'Editor test.png','https://example.test/original.png','Themed');
  insert into public.gym_assets(id,logo_id,filename,file_url,asset_type_id) values(a,l,'Editor test.png','https://example.test/original.png',type_id);
  update public.gym_logos set filename=filename where id=l;
  if not exists(select from public.gym_asset_assignments where asset_id=a and gym_id=g1 and file_url='https://example.test/original.png') then raise exception 'Mirror assignment failed'; end if;
  old_details=jsonb_build_object('filename','Editor test.png','file_url','https://example.test/original.png','gym_id',g1);
  new_details=jsonb_build_object('filename','Editor renamed.png','file_url','https://example.test/changed.png','gym_id',g2);
  row_after=public.save_logo_details(l,old_details,'Editor renamed.png','https://example.test/changed.png',g2);
  if row_after.variant<>'Themed' or row_after.gym_id<>g2 then raise exception 'Transfer/category preservation failed'; end if;
  if not exists(select from public.gym_assets where id=a and filename='Editor renamed.png' and file_url='https://example.test/changed.png') then raise exception 'Name/URL mirror failed'; end if;
  if not exists(select from public.gym_asset_assignments where asset_id=a and gym_id=g2 and file_url='https://example.test/changed.png') then raise exception 'Transfer mirror failed'; end if;
  begin
    perform public.save_logo_details(l,old_details,'Stale.png','https://example.test/stale.png',g1);
    raise exception 'Stale save accepted';
  exception when serialization_failure then null; end;
  perform public.save_logo_details(l,new_details,'Editor test.png','https://example.test/original.png',g1);
  if not exists(select from public.gym_asset_assignments where asset_id=a and gym_id=g1 and file_url='https://example.test/original.png') then raise exception 'Undo did not restore assignment'; end if;
  begin
    update public.gym_assets set filename='Old editor.png' where id=a;
    raise exception 'Legacy write accepted';
  exception when raise_exception then if sqlerrm not like 'This logo uses the shared logo editor.%' then raise; end if; end;
  begin
    update public.gym_asset_assignments set gym_id=g2 where asset_id=a;
    raise exception 'Legacy assignment accepted';
  exception when raise_exception then if sqlerrm not like 'Move this logo using its logo editor.%' then raise; end if; end;
  perform public.set_featured_gym_logo(g1,l);
  begin
    perform public.save_logo_details(l,old_details,'Editor test.png','https://example.test/original.png',g2);
    raise exception 'Featured transfer accepted';
  exception when raise_exception then if sqlerrm not like 'Choose another display logo%' then raise; end if; end;
  update public.gym_logos set is_main_logo=false,variant='Retired' where id=l;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  if exists(select from public.gym_assets where id=a) or exists(select from public.gym_asset_assignments where asset_id=a) then raise exception 'Retired mirror visible to visitor'; end if;
  begin
    perform public.save_logo_details(l,old_details,'Denied.png','https://example.test/denied.png',g2);
    raise exception 'Non-admin save accepted';
  exception when insufficient_privilege then null; end;
  update public.gym_logos set filename='Denied.png' where id=l;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'Non-admin direct update accepted'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
  begin
    perform public.save_logo_details(gen_random_uuid(),'{}','Denied.png','https://example.test/denied.png',gen_random_uuid());
    raise exception 'Anonymous save accepted';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
select 'PASS: canonical save, transfer, mirrors, category preservation, undo, stale edit protection, featured protection, legacy write rejection, retired visibility and visitor write denial; fixtures rolled back' as result;
