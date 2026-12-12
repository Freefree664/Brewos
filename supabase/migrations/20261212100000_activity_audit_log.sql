-- Privacy-conscious operational audit trail for each restaurant.
create table if not exists public.activity_audit_logs (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  entity_type text not null check (entity_type in (
    'orders','menu_items','staff_members','dining_tables','cafe_promotions',
    'reservation_requests','waitlist_entries','branches','cafe_memberships'
  )),
  entity_id uuid not null,
  action text not null check (action in ('INSERT','UPDATE','DELETE')),
  summary text not null check (char_length(summary) between 1 and 240),
  changed_fields text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint activity_audit_logs_changed_fields_limit check (cardinality(changed_fields) <= 20)
);

create index if not exists activity_audit_logs_cafe_created_idx
  on public.activity_audit_logs (cafe_id, created_at desc);
create index if not exists activity_audit_logs_branch_created_idx
  on public.activity_audit_logs (cafe_id, branch_id, created_at desc);

alter table public.activity_audit_logs enable row level security;
revoke all on public.activity_audit_logs from anon, authenticated;
grant select on public.activity_audit_logs to authenticated;

drop policy if exists "Owners and managers read cafe activity logs" on public.activity_audit_logs;
create policy "Owners and managers read cafe activity logs"
  on public.activity_audit_logs for select to authenticated
  using (public.has_cafe_role(cafe_id, array['owner','manager']::public.cafe_role[]));

create or replace function public.capture_activity_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row jsonb;
  new_row jsonb;
  row_data jsonb;
  target_cafe_id uuid;
  target_branch_id uuid;
  target_entity_id uuid;
  event_action text := tg_op;
  event_summary text;
  safe_fields text[] := array[
    'status','active','name','price_paise','role','assigned_waiter_id',
    'floor_position','starts_at','ends_at','discount_value','available',
    'full_name','table_name','title','redemption_count'
  ];
  changed text[];
  label text;
begin
  if tg_op <> 'INSERT' then old_row := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then new_row := to_jsonb(new); end if;
  row_data := coalesce(new_row, old_row);
  target_cafe_id := nullif(row_data->>'cafe_id','')::uuid;
  target_branch_id := nullif(row_data->>'branch_id','')::uuid;
  target_entity_id := nullif(row_data->>'id','')::uuid;

  if target_cafe_id is null or target_entity_id is null then
    return coalesce(new, old);
  end if;

  label := initcap(replace(tg_table_name, '_', ' '));
  event_summary := label || ' ' || lower(event_action);

  if tg_table_name = 'orders' then
    event_summary := 'Order #' || coalesce(row_data->>'order_number','?') ||
      case when row_data ? 'status' then ' · ' || coalesce(row_data->>'status','unknown') else '' end;
  elsif tg_table_name = 'menu_items' then
    event_summary := 'Menu item: ' || left(coalesce(row_data->>'name','Unnamed item'),100) || ' · ' || lower(event_action);
  elsif tg_table_name = 'staff_members' then
    event_summary := 'Staff profile: ' || left(coalesce(row_data->>'full_name','Staff member'),80) || ' · ' || lower(event_action);
  elsif tg_table_name = 'dining_tables' then
    event_summary := 'Dining table: ' || left(coalesce(row_data->>'table_name','Table'),80) || ' · ' || lower(event_action);
  elsif tg_table_name = 'cafe_promotions' then
    event_summary := 'Promotion: ' || left(coalesce(row_data->>'title','Offer'),90) || ' · ' || lower(event_action);
  elsif tg_table_name in ('reservation_requests','waitlist_entries') then
    event_summary := label || ' · ' || coalesce(row_data->>'status',lower(event_action));
  elsif tg_table_name = 'branches' then
    event_summary := 'Branch: ' || left(coalesce(row_data->>'name','Branch'),100) || ' · ' || lower(event_action);
  elsif tg_table_name = 'cafe_memberships' then
    event_summary := 'Restaurant team access changed';
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(field_name order by field_name), '{}'::text[])
      into changed
      from unnest(safe_fields) as field_name
      where old_row->field_name is distinct from new_row->field_name
        and (old_row ? field_name or new_row ? field_name);
  else
    changed := '{}'::text[];
  end if;

  insert into public.activity_audit_logs
    (cafe_id, branch_id, actor_id, entity_type, entity_id, action, summary, changed_fields)
  values
    (target_cafe_id, target_branch_id, auth.uid(), tg_table_name,
     target_entity_id, event_action, left(event_summary,240), changed);

  return coalesce(new, old);
end;
$$;

revoke all on function public.capture_activity_audit() from public, anon, authenticated;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'orders','menu_items','staff_members','dining_tables','cafe_promotions',
    'reservation_requests','waitlist_entries','branches','cafe_memberships'
  ] loop
    execute format('drop trigger if exists rivantoq_activity_audit on public.%I', target_table);
    execute format(
      'create trigger rivantoq_activity_audit after insert or update or delete on public.%I for each row execute function public.capture_activity_audit()',
      target_table
    );
  end loop;
end;
$$;
