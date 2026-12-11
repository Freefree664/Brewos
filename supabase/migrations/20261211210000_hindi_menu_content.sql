-- Optional Hindi menu content plus public restaurant-site branding projection.
-- Optional Hindi translations for café menu content.
alter table public.menu_items
  add column if not exists name_hi text,
  add column if not exists description_hi text;
alter table public.menu_categories
  add column if not exists name_hi text;

do $
begin
  if not exists(select 1 from pg_constraint where conrelid='public.menu_items'::regclass and conname='menu_items_name_hi_length_check') then
    alter table public.menu_items add constraint menu_items_name_hi_length_check check (name_hi is null or char_length(name_hi)<=120);
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.menu_items'::regclass and conname='menu_items_description_hi_length_check') then
    alter table public.menu_items add constraint menu_items_description_hi_length_check check (description_hi is null or char_length(description_hi)<=500);
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.menu_categories'::regclass and conname='menu_categories_name_hi_length_check') then
    alter table public.menu_categories add constraint menu_categories_name_hi_length_check check (name_hi is null or char_length(name_hi)<=100);
  end if;
end $;

alter table public.cafes
  add column if not exists tagline text not null default '',
  add column if not exists brand_color text not null default '#047857',
  add column if not exists website_url text,
  add column if not exists instagram_url text,
  add column if not exists facebook_url text;

do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.cafes'::regclass and conname='cafes_tagline_length_check') then
    alter table public.cafes add constraint cafes_tagline_length_check check (char_length(tagline)<=120);
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.cafes'::regclass and conname='cafes_brand_color_format_check') then
    alter table public.cafes add constraint cafes_brand_color_format_check check (brand_color ~ '^#[0-9A-Fa-f]{6}$');
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.cafes'::regclass and conname='cafes_website_url_https_check') then
    alter table public.cafes add constraint cafes_website_url_https_check check (website_url is null or website_url ~ '^https://[^[:space:]]+$');
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.cafes'::regclass and conname='cafes_instagram_url_check') then
    alter table public.cafes add constraint cafes_instagram_url_check check (instagram_url is null or instagram_url ~ '^https://(www\.)?instagram\.com/[^[:space:]]*$');
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.cafes'::regclass and conname='cafes_facebook_url_check') then
    alter table public.cafes add constraint cafes_facebook_url_check check (facebook_url is null or facebook_url ~ '^https://(www\.)?facebook\.com/[^[:space:]]*$');
  end if;
end $$;

create or replace function public.get_public_cafe_menu(p_slug text,p_branch_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
with selected as (
  select c.id,c.name,c.description,c.logo_url,c.tagline,c.brand_color,
         c.website_url,c.instagram_url,c.facebook_url,c.contact_email,c.contact_phone,
         b.id as branch_id,b.name as branch_name,b.address as branch_address,b.phone as branch_phone
  from public.cafes c
  join public.branches b on b.cafe_id=c.id and b.active=true
  where c.slug=lower(trim(p_slug))
    and c.status='approved'
    and (p_branch_id is null or b.id=p_branch_id)
  order by b.created_at
  limit 1
)
select pg_catalog.jsonb_build_object(
  'id',c.id,
  'name',c.name,
  'description',c.description,
  'logo_url',c.logo_url,
  'tagline',c.tagline,
  'brand_color',c.brand_color,
  'website_url',c.website_url,
  'instagram_url',c.instagram_url,
  'facebook_url',c.facebook_url,
  'contact_email',c.contact_email,
  'contact_phone',c.contact_phone,
  'branch',pg_catalog.jsonb_build_object(
    'id',c.branch_id,
    'name',c.branch_name,
    'address',c.branch_address,
    'phone',c.branch_phone
  ),
  'categories',coalesce((
    select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id',mc.id,
        'name',mc.name,
        'name_hi',mc.name_hi,
        'items',(
          select coalesce(pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'id',mi.id,
              'name',mi.name,
              'name_hi',mi.name_hi,
              'description',mi.description,
              'description_hi',mi.description_hi,
              'image_url',mi.image_url,
              'price_paise',mi.price_paise,
              'option_groups',coalesce((
                select pg_catalog.jsonb_agg(
                  pg_catalog.jsonb_build_object(
                    'id',g.id,
                    'name',g.name,
                    'required',g.required,
                    'min_select',g.min_select,
                    'max_select',g.max_select,
                    'options',(
                      select coalesce(pg_catalog.jsonb_agg(
                        pg_catalog.jsonb_build_object(
                          'id',o.id,
                          'name',o.name,
                          'extra_price_paise',o.extra_price_paise
                        ) order by o.sort_order,o.name
                      ),'[]'::jsonb)
                      from public.menu_item_options o
                      where o.group_id=g.id and o.active=true
                    )
                  ) order by g.sort_order,g.name
                )
                from public.menu_item_option_groups g
                where g.menu_item_id=mi.id
                  and g.cafe_id=c.id
                  and g.active=true
              ),'[]'::jsonb)
            ) order by mi.sort_order,mi.name
          ),'[]'::jsonb)
          from public.menu_items mi
          where mi.category_id=mc.id
            and mi.cafe_id=c.id
            and mi.is_available=true
            and (mi.branch_id is null or mi.branch_id=c.branch_id)
        )
      ) order by mc.sort_order,mc.name
    )
    from public.menu_categories mc
    where mc.cafe_id=c.id
      and mc.active=true
      and (mc.branch_id is null or mc.branch_id=c.branch_id)
  ),'[]'::jsonb)
)
from selected c;
$function$;
revoke all on function public.get_public_cafe_menu(text,uuid) from public;
grant execute on function public.get_public_cafe_menu(text,uuid) to anon,authenticated;
