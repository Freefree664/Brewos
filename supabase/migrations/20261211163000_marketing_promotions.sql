-- Branch-aware public promo codes with server-verified QR checkout discounts.
create table if not exists public.cafe_promotions (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes(id) on delete cascade,
  branch_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 100),
  code text not null check (code = upper(trim(code)) and code ~ '^[A-Z0-9_-]{3,30}$'),
  description text not null default '' check (char_length(description) <= 300),
  discount_type text not null check (discount_type in ('percentage','fixed')),
  discount_value integer not null check (
    (discount_type = 'percentage' and discount_value between 1 and 90) or
    (discount_type = 'fixed' and discount_value between 1 and 10000000)
  ),
  min_order_paise integer not null default 0 check (min_order_paise >= 0),
  max_discount_paise integer check (max_discount_paise is null or max_discount_paise >= 0),
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  redemption_count integer not null default 0 check (redemption_count >= 0),
  once_per_customer boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  active boolean not null default true,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cafe_promotions_id_cafe_key unique (id,cafe_id),
  constraint cafe_promotions_branch_cafe_fk foreign key (branch_id,cafe_id)
    references public.branches(id,cafe_id) on delete cascade,
  constraint cafe_promotions_dates_check check (ends_at is null or ends_at > starts_at),
  constraint cafe_promotions_redemption_cap_check check (max_redemptions is null or redemption_count <= max_redemptions)
);
create unique index if not exists cafe_promotions_cafe_code_uidx
  on public.cafe_promotions(cafe_id,upper(code));
create index if not exists cafe_promotions_cafe_branch_active_idx
  on public.cafe_promotions(cafe_id,branch_id,active,starts_at,ends_at);
alter table public.cafe_promotions enable row level security;
revoke all on table public.cafe_promotions from anon;
grant select,insert,update,delete on table public.cafe_promotions to authenticated;
drop policy if exists "Cafe managers read promotions" on public.cafe_promotions;
create policy "Cafe managers read promotions" on public.cafe_promotions
  for select to authenticated
  using (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));
drop policy if exists "Cafe managers create promotions" on public.cafe_promotions;
create policy "Cafe managers create promotions" on public.cafe_promotions
  for insert to authenticated
  with check (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));
drop policy if exists "Cafe managers update promotions" on public.cafe_promotions;
create policy "Cafe managers update promotions" on public.cafe_promotions
  for update to authenticated
  using (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]))
  with check (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));
drop policy if exists "Cafe managers delete promotions" on public.cafe_promotions;
create policy "Cafe managers delete promotions" on public.cafe_promotions
  for delete to authenticated
  using (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));

create table if not exists public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid not null references public.cafe_promotions(id) on delete cascade,
  cafe_id uuid not null references public.cafes(id) on delete cascade,
  branch_id uuid not null,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  customer_phone_hash text,
  discount_paise integer not null check (discount_paise > 0),
  created_at timestamptz not null default now(),
  constraint promo_redemptions_branch_cafe_fk foreign key (branch_id,cafe_id)
    references public.branches(id,cafe_id) on delete cascade,
  constraint promo_redemptions_promo_cafe_fk foreign key (promo_id,cafe_id)
    references public.cafe_promotions(id,cafe_id) on delete cascade
);
create index if not exists promo_redemptions_promo_created_idx
  on public.promo_redemptions(promo_id,created_at desc);
create unique index if not exists promo_redemptions_once_per_customer_uidx
  on public.promo_redemptions(promo_id,customer_phone_hash)
  where customer_phone_hash is not null;
alter table public.promo_redemptions enable row level security;
revoke all on table public.promo_redemptions from anon;
grant select on table public.promo_redemptions to authenticated;
drop policy if exists "Cafe managers read promo redemptions" on public.promo_redemptions;
create policy "Cafe managers read promo redemptions" on public.promo_redemptions
  for select to authenticated
  using (public.has_cafe_role(cafe_id,array['owner','manager']::public.cafe_role[]));

alter table public.orders add column if not exists promo_id uuid;
alter table public.orders add column if not exists promo_code_snapshot text;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.orders'::regclass and conname='orders_promo_id_fkey'
  ) then
    alter table public.orders add constraint orders_promo_id_fkey
      foreign key (promo_id) references public.cafe_promotions(id) on delete set null;
  end if;
end $$;

create or replace function public.get_public_cafe_promotions(p_slug text,p_branch_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,
    'title',p.title,
    'code',p.code,
    'description',p.description,
    'discount_type',p.discount_type,
    'discount_value',p.discount_value,
    'min_order_paise',p.min_order_paise,
    'max_discount_paise',p.max_discount_paise,
    'ends_at',p.ends_at
  ) order by p.created_at desc),'[]'::jsonb)
  from public.cafe_promotions p
  join public.cafes c on c.id=p.cafe_id
  where c.slug=lower(trim(coalesce(p_slug,'')))
    and c.status='approved'
    and p.active=true
    and (p.branch_id is null or p.branch_id=p_branch_id)
    and p.starts_at<=now()
    and (p.ends_at is null or p.ends_at>now())
    and (p.max_redemptions is null or p.redemption_count<p.max_redemptions);
$function$;
revoke all on function public.get_public_cafe_promotions(text,uuid) from public;
grant execute on function public.get_public_cafe_promotions(text,uuid) to anon,authenticated;

create or replace function public.submit_guest_order_customized_with_promo(
  p_token text,
  p_pin text,
  p_items jsonb,
  p_notes text default null,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_promo_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
  v_order public.orders%rowtype;
  v_promo public.cafe_promotions%rowtype;
  v_code text;
  v_phone_hash text;
  v_discount integer;
  v_total integer;
begin
  v_result:=public.submit_guest_order_customized(
    p_token,p_pin,p_items,p_notes,p_customer_name,p_customer_phone
  );
  if v_result ? 'error' then return v_result; end if;

  v_code:=upper(trim(coalesce(p_promo_code,'')));
  if v_code='' then return v_result; end if;
  if v_code !~ '^[A-Z0-9_-]{3,30}$' then
    raise exception 'Enter a valid promo code.';
  end if;

  select * into v_order
  from public.orders o
  where o.id=(v_result->>'order_id')::uuid
  for update;
  if not found then raise exception 'Your order could not be verified. Please try again.'; end if;

  select * into v_promo
  from public.cafe_promotions p
  where p.cafe_id=v_order.cafe_id
    and upper(p.code)=v_code
    and p.active=true
    and (p.branch_id is null or p.branch_id=v_order.branch_id)
    and p.starts_at<=now()
    and (p.ends_at is null or p.ends_at>now())
  for update;
  if not found then raise exception 'This promo code is invalid, unavailable or expired.'; end if;

  if v_order.subtotal_paise<v_promo.min_order_paise then
    raise exception 'This promo requires a minimum order of ₹% .',to_char(v_promo.min_order_paise/100.0,'FM999999990.00');
  end if;
  if v_promo.max_redemptions is not null and v_promo.redemption_count>=v_promo.max_redemptions then
    raise exception 'This promo has reached its redemption limit.';
  end if;

  v_phone_hash:=null;
  if v_promo.once_per_customer then
    if nullif(trim(coalesce(v_order.customer_phone,'')),'') is null then
      raise exception 'Enter a mobile number to use this one-time customer offer.';
    end if;
    v_phone_hash:=encode(extensions.digest(
      regexp_replace(v_order.customer_phone,'[^0-9]','','g'),'sha256'
    ),'hex');
    if exists(
      select 1 from public.promo_redemptions r
      where r.promo_id=v_promo.id and r.customer_phone_hash=v_phone_hash
    ) then
      raise exception 'This promo code has already been used for this mobile number.';
    end if;
  end if;

  if v_promo.discount_type='percentage' then
    v_discount:=floor(v_order.subtotal_paise::numeric*v_promo.discount_value/100)::integer;
  else
    v_discount:=least(v_promo.discount_value,v_order.subtotal_paise);
  end if;
  if v_promo.max_discount_paise is not null then
    v_discount:=least(v_discount,v_promo.max_discount_paise);
  end if;
  v_discount:=greatest(0,least(v_discount,v_order.subtotal_paise));
  if v_discount<=0 then raise exception 'This promo does not create a discount for this order.'; end if;
  v_total:=greatest(coalesce(v_order.total_paise,0)-v_discount,0);

  update public.orders
  set discount_paise=v_discount,
      total_paise=v_total,
      promo_id=v_promo.id,
      promo_code_snapshot=v_promo.code,
      updated_at=now()
  where id=v_order.id;

  insert into public.promo_redemptions(
    promo_id,cafe_id,branch_id,order_id,customer_phone_hash,discount_paise
  ) values(
    v_promo.id,v_order.cafe_id,v_order.branch_id,v_order.id,v_phone_hash,v_discount
  );

  update public.cafe_promotions
  set redemption_count=redemption_count+1,updated_at=now()
  where id=v_promo.id;

  return v_result || jsonb_build_object(
    'discount_paise',v_discount,
    'total_paise',v_total,
    'promo_code',v_promo.code
  );
end;
$function$;
revoke all on function public.submit_guest_order_customized_with_promo(text,text,jsonb,text,text,text,text) from public;
grant execute on function public.submit_guest_order_customized_with_promo(text,text,jsonb,text,text,text,text) to anon,authenticated;

-- Cover the branch foreign keys used by branch-scoped reservation and waitlist queries.
create index if not exists reservation_requests_branch_id_idx on public.reservation_requests(branch_id);
create index if not exists waitlist_entries_branch_id_idx on public.waitlist_entries(branch_id);
