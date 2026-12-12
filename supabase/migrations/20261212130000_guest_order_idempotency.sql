create table if not exists public.guest_order_idempotency (
  request_id uuid primary key,
  table_id uuid not null references public.dining_tables(id) on delete cascade,
  payload_hash text not null check (payload_hash ~ '^[a-f0-9]{64}$'),
  order_id uuid not null references public.orders(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists guest_order_idempotency_created_at_idx
  on public.guest_order_idempotency (created_at);

alter table public.guest_order_idempotency enable row level security;
revoke all on table public.guest_order_idempotency from public, anon, authenticated;

create or replace function public.submit_guest_order_customized_with_promo_idempotent(
  p_request_id uuid,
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
  v_table_id uuid;
  v_payload_hash text;
  v_existing_hash text;
  v_existing_order_id uuid;
  v_existing_status text;
  v_result jsonb;
begin
  if p_request_id is null then
    raise exception 'A request ID is required. Please retry your order.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text, 0));

  select dt.id into v_table_id
  from public.dining_tables dt
  where dt.qr_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and dt.active = true;

  if v_table_id is null then
    return public.submit_guest_order_customized_with_promo(
      p_token, p_pin, p_items, p_notes, p_customer_name, p_customer_phone, p_promo_code
    );
  end if;

  v_payload_hash := encode(
    extensions.digest(
      pg_catalog.concat_ws(
        E'\x1f',
        coalesce(p_token, ''),
        coalesce(p_pin, ''),
        coalesce(p_items, 'null'::jsonb)::text,
        coalesce(p_notes, ''),
        coalesce(p_customer_name, ''),
        coalesce(p_customer_phone, ''),
        coalesce(p_promo_code, '')
      ),
      'sha256'
    ),
    'hex'
  );

  select g.payload_hash, g.order_id, o.status
    into v_existing_hash, v_existing_order_id, v_existing_status
  from public.guest_order_idempotency g
  left join public.orders o on o.id = g.order_id
  where g.request_id = p_request_id;

  if found then
    if v_existing_hash <> v_payload_hash then
      raise exception 'This order retry key was already used with different cart details. Start a new order attempt.';
    end if;
    return jsonb_build_object('order_id', v_existing_order_id, 'status', coalesce(v_existing_status, 'pending'), 'idempotent_replay', true);
  end if;

  v_result := public.submit_guest_order_customized_with_promo(
    p_token, p_pin, p_items, p_notes, p_customer_name, p_customer_phone, p_promo_code
  );

  if v_result is null or not (v_result ? 'order_id') then
    return coalesce(v_result, '{}'::jsonb);
  end if;

  insert into public.guest_order_idempotency (request_id, table_id, payload_hash, order_id)
  values (p_request_id, v_table_id, v_payload_hash, (v_result->>'order_id')::uuid);

  return v_result || jsonb_build_object('idempotent_replay', false);
end;
$function$;

revoke all on function public.submit_guest_order_customized_with_promo_idempotent(uuid, text, text, jsonb, text, text, text, text) from public;
grant execute on function public.submit_guest_order_customized_with_promo_idempotent(uuid, text, text, jsonb, text, text, text, text) to anon, authenticated;
