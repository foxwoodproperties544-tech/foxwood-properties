-- Name the monthly plan in the "a payment needs your check" email.
do $$
declare d text := pg_get_functiondef('public.submit_till_code(text,text)'::regprocedure);
begin
  d := replace(d, $q$when t.tier = 'company_page' then 'Company page, 1 month'$q$, $q$when t.tier = 'company_page' then 'Monthly plan with company page, 1 month' when t.purpose = 'upgrade_tier' and t.tier = 'monthly' then 'Monthly plan, 1 month'$q$);
  execute d;
end $$;
