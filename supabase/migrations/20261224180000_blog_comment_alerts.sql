-- New blog comments: clean counters, a limit against spam, nobody can pose as Foxwood, and alerts for admins and readers.
create function public.guard_blog_comment() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or public.has_role(auth.uid(), 'admin') then return new; end if;
  if new.author_name ~* 'foxwood' then raise exception 'Please use your own name.'; end if;
  new.like_count := 0;
  new.report_count := 0;
  new.created_at := now();
  if (select count(*) from public.blog_comments where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You have posted several comments. Please try again in an hour.';
  end if;
  return new;
end $$;
create trigger trg_guard_blog_comment before insert on public.blog_comments for each row execute function public.guard_blog_comment();

create function public.notify_blog_comment() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_title text; v_slug text; v_parent uuid; v_name text;
begin
  begin
    if tg_table_name = 'blog_comment_reports' then
      select c.author_name || ': ' || c.body into v_name from public.blog_comments c where c.id = new.comment_id;
      perform public.tell_admins('comment_reported', 'Someone reported a blog comment', concat_ws('. ', 'Reason: ' || new.reason, v_name), '/admin/comments');
      return null;
    end if;
    if tg_op = 'INSERT' and new.status = 'pending' then
      perform public.tell_admins('comment_new', 'A blog comment is waiting for your approval', new.author_name || ': ' || new.body, '/admin/comments');
    elsif new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
      select title, slug into v_title, v_slug from public.blog_posts where id = new.post_id;
      if tg_op = 'UPDATE' then
        perform public.tell_user(new.author_id, 'comment_live', 'Your comment is now on our blog', v_title, '/blog/' || v_slug || '#comments');
      end if;
      select author_id into v_parent from public.blog_comments where id = new.parent_id;
      if v_parent is distinct from new.author_id then
        perform public.tell_user(v_parent, 'comment_reply', new.author_name || ' replied to your comment', new.body, '/blog/' || v_slug || '#comments');
      end if;
    end if;
  exception when others then raise warning 'comment alert failed: %', sqlerrm;
  end;
  return null;
end $$;
create trigger trg_notify_blog_comment after insert or update of status on public.blog_comments for each row execute function public.notify_blog_comment();
create trigger trg_notify_blog_comment after insert on public.blog_comment_reports for each row execute function public.notify_blog_comment();
revoke all on function public.guard_blog_comment(), public.notify_blog_comment() from public, anon, authenticated;
