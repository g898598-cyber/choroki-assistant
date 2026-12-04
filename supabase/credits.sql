-- CHOROKI credits v3.3: run in Supabase SQL editor as project owner.
-- No payment is accepted until a verified payment integration is activated.
begin;
create table if not exists public.choroki_wallet (
  user_id uuid primary key references auth.users(id) on delete cascade,
  free_balance integer not null default 30 check(free_balance between 0 and 30),
  bonus_balance integer not null default 0 check(bonus_balance >= 0),
  paid_balance integer not null default 0 check(paid_balance >= 0),
  free_day date not null default ((now() at time zone 'Asia/Seoul')::date),
  invite_code uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create table if not exists public.choroki_referral (
  invitee uuid primary key references auth.users(id) on delete cascade,
  inviter uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), check(invitee<>inviter)
);
create table if not exists public.choroki_orders (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 pack text not null, amount_krw integer not null, credits integer not null,
 status text not null default 'pending' check(status in ('pending','paid','cancelled')),
 payment_ref text unique, created_at timestamptz not null default now()
);
create table if not exists public.choroki_usage (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 bucket text not null check(bucket in ('free','bonus','paid')),
 usage_day date not null, status text not null default 'reserved' check(status in ('reserved','done','refunded')),
 created_at timestamptz not null default now()
);
alter table public.choroki_wallet enable row level security;
alter table public.choroki_referral enable row level security;
alter table public.choroki_orders enable row level security;
alter table public.choroki_usage enable row level security;
revoke all on public.choroki_wallet,public.choroki_referral,public.choroki_orders,public.choroki_usage from anon,authenticated;
grant select on public.choroki_orders to service_role;
-- All access is through narrowly scoped functions; client cannot write balances.
create or replace function public.choroki_refresh(p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
 if p_user is null or not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then raise exception 'Verified account required'; end if;
 insert into public.choroki_wallet(user_id) values(p_user) on conflict do nothing;
 update public.choroki_wallet set free_balance=30,free_day=d where user_id=p_user and free_day<d;
end $$;
create or replace function public.choroki_balance() returns jsonb
language plpgsql security definer set search_path='' as $$
declare w public.choroki_wallet; u uuid:=auth.uid();
begin
 perform public.choroki_refresh(u);
 select * into w from public.choroki_wallet where user_id=u;
 return jsonb_build_object('free',w.free_balance,'bonus',w.bonus_balance,'paid',w.paid_balance,'invite_code',w.invite_code,'day',w.free_day);
end $$;
create or replace function public.choroki_redeem_invite(p_code uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); inviter_id uuid; n integer;
begin
 perform public.choroki_refresh(u);
 select user_id into inviter_id from public.choroki_wallet where invite_code=p_code;
 if inviter_id is null or inviter_id=u then return false; end if;
 -- Only newly verified accounts may redeem once; serialize referral rewards.
 if not exists(select 1 from auth.users where id=u and created_at>now()-interval '24 hours' and email_confirmed_at is not null) then return false; end if;
 perform pg_advisory_xact_lock(338921);
 if exists(select 1 from public.choroki_referral where invitee=u) then return false; end if;
 select count(*) into n from public.choroki_referral where inviter=inviter_id and (created_at at time zone 'Asia/Seoul')::date=(now() at time zone 'Asia/Seoul')::date;
 if n>=3 then return false; end if;
 insert into public.choroki_referral(invitee,inviter) values(u,inviter_id);
 update public.choroki_wallet set bonus_balance=bonus_balance+20 where user_id=inviter_id;
 return true;
end $$;
create or replace function public.choroki_new_order(p_pack text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a int; c int; o public.choroki_orders;
begin
 perform public.choroki_refresh(u);
 case p_pack when 'starter' then a:=3920;c:=300; when 'plus' then a:=7920;c:=800; when 'pro' then a:=15920;c:=2000; else raise exception 'Invalid pack'; end case;
 perform pg_advisory_xact_lock(hashtext(u::text));
 select * into o from public.choroki_orders where user_id=u and pack=p_pack and amount_krw=a and credits=c and status='pending' and created_at>now()-interval '1 day' order by created_at desc limit 1;
 if o.id is null then insert into public.choroki_orders(user_id,pack,amount_krw,credits) values(u,p_pack,a,c) returning * into o; end if;
 return to_jsonb(o);
end $$;
-- Called only by trusted backend after actual payment verification (never by client).
create or replace function public.choroki_confirm_payment(p_order uuid,p_amount integer,p_ref text) returns boolean
language plpgsql security definer set search_path='' as $$
declare o public.choroki_orders;
begin
 select * into o from public.choroki_orders where id=p_order for update;
 if o.id is null or o.amount_krw<>p_amount or length(coalesce(p_ref,''))<3 then raise exception 'Invalid payment'; end if;
 if o.status='paid' then return o.payment_ref=p_ref; end if;
 if o.status<>'pending' then raise exception 'Order unavailable'; end if;
 update public.choroki_orders set status='paid',payment_ref=p_ref where id=o.id;
 update public.choroki_wallet set paid_balance=paid_balance+o.credits where user_id=o.user_id;
 return true;
end $$;
create or replace function public.choroki_reserve(p_user uuid,p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare w public.choroki_wallet; b text;
begin
 perform public.choroki_refresh(p_user);
 select * into w from public.choroki_wallet where user_id=p_user for update;
 if exists(select 1 from public.choroki_usage where id=p_id) then return false; end if;
 if w.free_balance>0 then b:='free'; update public.choroki_wallet set free_balance=free_balance-1 where user_id=p_user;
 elsif w.bonus_balance>0 then b:='bonus';update public.choroki_wallet set bonus_balance=bonus_balance-1 where user_id=p_user;
 elsif w.paid_balance>0 then b:='paid';update public.choroki_wallet set paid_balance=paid_balance-1 where user_id=p_user;
 else return false; end if;
 insert into public.choroki_usage(id,user_id,bucket,usage_day) values(p_id,p_user,b,w.free_day);
 return true;
end $$;
create or replace function public.choroki_finish(p_user uuid,p_id uuid,p_ok boolean) returns void
language plpgsql security definer set search_path='' as $$
declare r public.choroki_usage;
begin
 perform public.choroki_refresh(p_user);
 perform 1 from public.choroki_wallet where user_id=p_user for update;
 select * into r from public.choroki_usage where id=p_id and user_id=p_user for update;
 if r.id is null or r.status<>'reserved' then return; end if;
 if not p_ok then
  if r.bucket='free' then update public.choroki_wallet set free_balance=least(30,free_balance+1) where user_id=p_user and free_day=r.usage_day;
  elsif r.bucket='bonus' then update public.choroki_wallet set bonus_balance=bonus_balance+1 where user_id=p_user;
  else update public.choroki_wallet set paid_balance=paid_balance+1 where user_id=p_user; end if;
 end if;
 update public.choroki_usage set status=case when p_ok then 'done' else 'refunded' end where id=p_id;
end $$;
revoke all on function public.choroki_refresh(uuid),public.choroki_balance(),public.choroki_redeem_invite(uuid),public.choroki_new_order(text),public.choroki_confirm_payment(uuid,integer,text),public.choroki_reserve(uuid,uuid),public.choroki_finish(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.choroki_balance(),public.choroki_redeem_invite(uuid),public.choroki_new_order(text) to authenticated;
grant execute on function public.choroki_refresh(uuid),public.choroki_confirm_payment(uuid,integer,text),public.choroki_reserve(uuid,uuid),public.choroki_finish(uuid,uuid,boolean) to service_role;
commit;