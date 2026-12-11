-- Public reservation requests and walk-in waitlist, with owner/manager-only access.
create table if not exists public.reservation_requests (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 100),
  customer_phone text not null check (char_length(trim(customer_phone)) between 7 and 20),
  party_size integer not null check (party_size between 1 and 20),
  starts_at timestamptz not null,
  notes text not null default '' check (char_length(notes) <= 500),
  status text not null default 'pending'
    check (status in ('pending','confirmed','arrived','completed','cancelled','no_show')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reservation_requests_branch_start_idx
  on public.reservation_requests(cafe_id,branch_id,starts_at);
create index if not exists reservation_requests_phone_recent_idx
  on public.reservation_requests(cafe_id,customer_phone,created_at desc);
alter table public.reservation_requests enable row level security;
drop policy if exists "Cafe managers read reservation requests" on public.reservation_requests;
create policy "Cafe managers read reservation requests"
  on public.reservation_requests for select to authenticated
  using (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));
drop policy if exists "Cafe managers update reservation requests" on public.reservation_requests;
create policy "Cafe managers update reservation requests"
  on public.reservation_requests for update to authenticated
  using (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]))
  with check (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));
revoke all on table public.reservation_requests from anon;
grant select,update on table public.reservation_requests to authenticated;

create table if not exists public.waitlist_entries (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 100),
  customer_phone text not null check (char_length(trim(customer_phone)) between 7 and 20),
  party_size integer not null check (party_size between 1 and 20),
  notes text not null default '' check (char_length(notes) <= 500),
  status text not null default 'waiting'
    check (status in ('waiting','notified','seated','cancelled','no_show')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists waitlist_entries_branch_created_idx
  on public.waitlist_entries(cafe_id,branch_id,status,created_at);
create index if not exists waitlist_entries_phone_recent_idx
  on public.waitlist_entries(cafe_id,customer_phone,created_at desc);
alter table public.waitlist_entries enable row level security;
drop policy if exists "Cafe managers read waitlist entries" on public.waitlist_entries;
create policy "Cafe managers read waitlist entries"
  on public.waitlist_entries for select to authenticated
  using (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));
drop policy if exists "Cafe managers update waitlist entries" on public.waitlist_entries;
create policy "Cafe managers update waitlist entries"
  on public.waitlist_entries for update to authenticated
  using (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]))
  with check (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));
revoke all on table public.waitlist_entries from anon;
grant select,update on table public.waitlist_entries to authenticated;

create or replace function public.get_public_reservation_info(p_slug text)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cafe_name',c.name,
    'branches',coalesce((
      select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'address',b.address) order by b.created_at)
      from public.branches b
      where b.cafe_id=c.id and b.active=true
    ),'[]'::jsonb)
  )
  from public.cafes c
  where c.slug=lower(trim(coalesce(p_slug,'')))
    and c.status='approved'
  limit 1;
$$;
revoke all on function public.get_public_reservation_info(text) from public;
grant execute on function public.get_public_reservation_info(text) to anon,authenticated;

create or replace function public.create_public_reservation(
  p_slug text,
  p_branch_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_party_size integer,
  p_starts_at timestamptz,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cafe_id uuid;
  v_phone text;
  v_name text;
  v_id uuid;
begin
  if coalesce(length(trim(p_slug)),0)<2 or coalesce(length(trim(p_slug)),0)>80 then
    raise exception 'This booking link is not valid.';
  end if;
  v_name:=left(trim(coalesce(p_customer_name,'')),100);
  v_phone:=left(trim(coalesce(p_customer_phone,'')),20);
  if char_length(v_name)<1 then raise exception 'Enter your name.'; end if;
  if v_phone !~ '^\+?[0-9][0-9 -]{5,18}$' then raise exception 'Enter a valid phone number.'; end if;
  if p_party_size is null or p_party_size<1 or p_party_size>20 then raise exception 'Party size must be between 1 and 20.'; end if;
  if p_starts_at is null or p_starts_at<now()+interval '15 minutes' or p_starts_at>now()+interval '90 days' then
    raise exception 'Choose a time at least 15 minutes from now and within the next 90 days.';
  end if;
  if char_length(coalesce(p_notes,''))>500 then raise exception 'Notes must be 500 characters or fewer.'; end if;

  select c.id into v_cafe_id
  from public.cafes c
  where c.slug=lower(trim(p_slug)) and c.status='approved';
  if v_cafe_id is null then raise exception 'This café is not accepting booking requests.'; end if;
  if not exists(select 1 from public.branches b where b.id=p_branch_id and b.cafe_id=v_cafe_id and b.active=true) then
    raise exception 'Choose an active branch.';
  end if;
  if (select count(*) from public.reservation_requests r
      where r.cafe_id=v_cafe_id and r.customer_phone=v_phone
        and r.created_at>now()-interval '10 minutes')>=3 then
    raise exception 'Too many recent requests. Please try again in a few minutes.';
  end if;

  insert into public.reservation_requests(cafe_id,branch_id,customer_name,customer_phone,party_size,starts_at,notes)
  values(v_cafe_id,p_branch_id,v_name,v_phone,p_party_size,p_starts_at,trim(coalesce(p_notes,'')))
  returning id into v_id;
  return jsonb_build_object('request_id',v_id,'status','pending');
end;
$$;
revoke all on function public.create_public_reservation(text,uuid,text,text,integer,timestamptz,text) from public;
grant execute on function public.create_public_reservation(text,uuid,text,text,integer,timestamptz,text) to anon,authenticated;

create or replace function public.join_public_waitlist(
  p_slug text,
  p_branch_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_party_size integer,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cafe_id uuid;
  v_phone text;
  v_name text;
  v_id uuid;
begin
  if coalesce(length(trim(p_slug)),0)<2 or coalesce(length(trim(p_slug)),0)>80 then
    raise exception 'This waitlist link is not valid.';
  end if;
  v_name:=left(trim(coalesce(p_customer_name,'')),100);
  v_phone:=left(trim(coalesce(p_customer_phone,'')),20);
  if char_length(v_name)<1 then raise exception 'Enter your name.'; end if;
  if v_phone !~ '^\+?[0-9][0-9 -]{5,18}$' then raise exception 'Enter a valid phone number.'; end if;
  if p_party_size is null or p_party_size<1 or p_party_size>20 then raise exception 'Party size must be between 1 and 20.'; end if;
  if char_length(coalesce(p_notes,''))>500 then raise exception 'Notes must be 500 characters or fewer.'; end if;

  select c.id into v_cafe_id
  from public.cafes c
  where c.slug=lower(trim(p_slug)) and c.status='approved';
  if v_cafe_id is null then raise exception 'This café is not accepting waitlist requests.'; end if;
  if not exists(select 1 from public.branches b where b.id=p_branch_id and b.cafe_id=v_cafe_id and b.active=true) then
    raise exception 'Choose an active branch.';
  end if;
  if (select count(*) from public.waitlist_entries w
      where w.cafe_id=v_cafe_id and w.customer_phone=v_phone
        and w.created_at>now()-interval '10 minutes'
        and w.status in ('waiting','notified'))>=3 then
    raise exception 'You already have recent waitlist requests. Please ask café staff for help.';
  end if;

  insert into public.waitlist_entries(cafe_id,branch_id,customer_name,customer_phone,party_size,notes)
  values(v_cafe_id,p_branch_id,v_name,v_phone,p_party_size,trim(coalesce(p_notes,'')))
  returning id into v_id;
  return jsonb_build_object('entry_id',v_id,'status','waiting');
end;
$$;
revoke all on function public.join_public_waitlist(text,uuid,text,text,integer,text) from public;
grant execute on function public.join_public_waitlist(text,uuid,text,text,integer,text) to anon,authenticated;
