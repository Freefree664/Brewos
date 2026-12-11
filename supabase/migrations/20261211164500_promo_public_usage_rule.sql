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
    'once_per_customer',p.once_per_customer,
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
