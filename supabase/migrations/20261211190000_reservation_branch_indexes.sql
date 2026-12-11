-- Add FK indexes after reservation and waitlist tables are present.
create index if not exists reservation_requests_branch_id_idx on public.reservation_requests(branch_id);
create index if not exists waitlist_entries_branch_id_idx on public.waitlist_entries(branch_id);
