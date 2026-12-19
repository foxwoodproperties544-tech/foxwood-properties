-- The view read address_line, which visitors may not select, so every anonymous
-- read of public_profiles failed. Keep the column, but never expose the address.
create or replace view public.public_profiles with (security_invoker = on) as
select id, full_name, avatar_url, company_name, bio, verified, role_primary, county, town,
  null::text as address_line,
  phone, phone_verified, whatsapp, email_public, website, facebook_url, instagram_url,
  linkedin_url, twitter_url, tiktok_url, services, service_areas, specialties, languages,
  years_experience, license_number, office_hours, profile_completed_at, agent_verification_status,
  (kyc_status = 'approved'::public.kyc_status) as kyc_verified, created_at
from public.profiles;
