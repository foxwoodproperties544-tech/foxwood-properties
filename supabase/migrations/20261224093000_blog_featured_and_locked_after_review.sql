-- 1. An admin can feature a blog post for free.
alter table public.blog_posts add column if not exists is_featured boolean not null default false;

-- 2. A writer cannot feature a post, send it for review without paying,
--    or change the words of a post after it was sent for review or published.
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
    new.is_featured := false;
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
  new.is_featured := old.is_featured;
  new.published_at := old.published_at;
  new.submitted_at := old.submitted_at;
  new.expires_at := old.expires_at;
  new.reviewed_at := old.reviewed_at;
  new.reviewed_by := old.reviewed_by;
  new.admin_notes := old.admin_notes;
  new.view_count := old.view_count;
  new.plagiarism_score := old.plagiarism_score;
  new.plagiarism_report := old.plagiarism_report;
  new.plagiarism_checked_at := old.plagiarism_checked_at;
  if old.status in ('draft', 'pending_payment', 'changes_requested', 'rejected') then
    if new.status is distinct from old.status and new.status <> 'draft' then
      new.status := old.status;
    end if;
  else
    new.status := old.status;
    new.title := old.title;
    new.slug := old.slug;
    new.excerpt := old.excerpt;
    new.content := old.content;
    new.category := old.category;
    new.tags := old.tags;
    new.cover_image := old.cover_image;
    new.cover_alt := old.cover_alt;
    new.seo_title := old.seo_title;
    new.seo_description := old.seo_description;
    new.reading_minutes := old.reading_minutes;
  end if;
  return new;
end; $function$;
