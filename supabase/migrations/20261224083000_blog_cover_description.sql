-- Words that describe a blog post's cover photo, for Google and for people who cannot see it.
alter table public.blog_posts add column if not exists cover_alt text;
