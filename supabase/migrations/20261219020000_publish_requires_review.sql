-- Only an admin or the website's server may publish, feature or verify.
-- Ordinary users can save drafts and submit for review.
alter table public.properties alter column status set default 'draft';

create or replace function public.guard_property_privileged_columns()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null or public.has_role(auth.uid(), 'admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.verified := false;
    new.verified_at := null;
    new.verified_by := null;
    new.featured := false;
    new.is_featured := false;
    new.featured_until := null;
    new.published_at := null;
    new.expires_at := null;
    if new.status is null or new.status not in ('draft','pending_payment','pending') then
      new.status := 'draft';
    end if;
    return new;
  end if;
  new.owner_id := old.owner_id;
  new.verified := old.verified;
  new.verified_at := old.verified_at;
  new.verified_by := old.verified_by;
  new.featured := old.featured;
  new.is_featured := old.is_featured;
  new.featured_until := old.featured_until;
  new.expires_at := old.expires_at;
  if new.published_at is not null then
    new.published_at := old.published_at;
  end if;
  if new.status is distinct from old.status
     and (new.status is null or new.status not in ('draft','pending_payment','pending','archived')) then
    new.status := old.status;
  end if;
  return new;
end; $function$;

drop trigger if exists trg_guard_property_privileged_columns on public.properties;
create trigger trg_guard_property_privileged_columns
  before insert or update on public.properties
  for each row execute function public.guard_property_privileged_columns();

create or replace function public.guard_blog_post_columns()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null or public.has_role(auth.uid(), 'admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.package_id := null;
    new.is_sponsored := false;
    new.published_at := null;
    new.submitted_at := null;
    new.expires_at := null;
    new.reviewed_at := null;
    new.reviewed_by := null;
    new.admin_notes := null;
    new.view_count := 0;
    new.plagiarism_score := null;
    new.plagiarism_report := null;
    new.plagiarism_checked_at := null;
    return new;
  end if;
  new.author_id := old.author_id;
  new.package_id := old.package_id;
  new.is_sponsored := old.is_sponsored;
  new.published_at := old.published_at;
  new.expires_at := old.expires_at;
  new.reviewed_at := old.reviewed_at;
  new.reviewed_by := old.reviewed_by;
  new.admin_notes := old.admin_notes;
  new.view_count := old.view_count;
  new.plagiarism_score := old.plagiarism_score;
  new.plagiarism_report := old.plagiarism_report;
  new.plagiarism_checked_at := old.plagiarism_checked_at;
  if new.status is distinct from old.status
     and new.status not in ('draft','pending_review') then
    new.status := old.status;
  end if;
  return new;
end; $function$;

drop trigger if exists trg_guard_blog_post_columns on public.blog_posts;
create trigger trg_guard_blog_post_columns
  before insert or update on public.blog_posts
  for each row execute function public.guard_blog_post_columns();
