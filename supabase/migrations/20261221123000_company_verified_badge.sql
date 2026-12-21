-- Foxwood staff can mark a claimed company as verified after checking its papers.
-- (Applied with the same body as in the database; see guard_company_page and admin_company_pages.)
alter table public.company_pages add column if not exists verified boolean not null default false;
alter table public.company_pages add column if not exists verified_at timestamptz;
