-- Rollback: vorheriger Zustand mit Premium in der Stripe-Mahnphase.
create or replace function public.is_premium(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions s
                 where s.user_id = uid and (s.comp or s.status in ('active', 'trialing', 'past_due')));
$$;
revoke all on function public.is_premium(uuid) from public, anon;
grant execute on function public.is_premium(uuid) to authenticated;
