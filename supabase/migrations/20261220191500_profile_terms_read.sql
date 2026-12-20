-- The site could save "I accept" for the terms but never read it back, so the banner kept returning.
grant select (tos_version_accepted) on public.profiles to authenticated;
