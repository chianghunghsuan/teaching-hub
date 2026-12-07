-- =====================================================================
-- 江璿物理：資料庫權限鎖定
--
-- 執行方式：Supabase 後台 → SQL Editor → 貼上整份 → Run
-- 執行前：
--   1. 你已經在 Authentication → Users 建立了自己的帳號
--   2. 你已經用新版後台在手機和電腦都登入過一次
--   不用改任何內容：第一次執行時，會把「唯一的那個帳號」設為管理員。
--
-- 執行後：
--   - 只有你（admin_users 名單上的帳號）能讀寫課表、鐘點、進度、錄音
--   - news（科學新聞）維持任何人可讀，只有你或 secret key 能寫
--   - 未登入的人用公開金鑰什麼私人資料都讀不到
--
-- 整份包在一個交易裡：任何一步失敗就全部不生效，不會把你鎖在門外。
-- 可以重複執行。
-- =====================================================================

begin;

-- ---------- 管理員名單 ----------
create table if not exists public.admin_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

-- ---------- 步驟 0：把你自己加進名單 ----------
-- 名單還是空的時候，系統裡必須剛好只有一個帳號（你），就把它設為管理員。
-- 已經有名單（重複執行）就不動它。
do $$
declare n int;
begin
  if not exists (select 1 from public.admin_users) then
    select count(*) into n from auth.users;
    if n <> 1 then
      raise exception '系統裡有 % 個帳號，不確定哪一個是你，所以沒有改動任何東西。請在 Authentication → Users 只留下你自己的帳號後再執行。', n;
    end if;
    insert into public.admin_users (user_id) select id from auth.users;
  end if;
end $$;

-- ---------- 判斷「目前登入的人是不是管理員」 ----------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admin_users where user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- 資料表：清掉舊規則，只留管理員 ----------
do $$
declare
  t text;
  p record;
  private_tables text[] := array['schools','semesters','classes','recurring','sessions',
                                 'progress','exams','holidays','recordings'];
begin
  foreach t in array private_tables || array['news'] loop
    if to_regclass(format('public.%I', t)) is null then
      raise notice '略過不存在的資料表 %', t;
      continue;
    end if;
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
  end loop;

  foreach t in array private_tables loop
    if to_regclass(format('public.%I', t)) is null then continue; end if;
    execute format(
      'create policy admin_all on public.%I for all to authenticated
         using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

-- news：任何人可讀；寫入只限管理員（每日新聞排程用 secret key，不受這條限制）
create policy news_public_read on public.news
  for select to anon, authenticated using (true);
create policy news_admin_write on public.news
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- 錄音檔儲存空間：改成私有，只有管理員能存取 ----------
update storage.buckets set public = false where id = 'recordings';

do $$
declare p record;
begin
  for p in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') ilike '%recordings%' or coalesce(with_check, '') ilike '%recordings%')
  loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;

create policy recordings_admin_all on storage.objects
  for all to authenticated
  using (bucket_id = 'recordings' and (select public.is_admin()))
  with check (bucket_id = 'recordings' and (select public.is_admin()));

commit;

-- 執行成功後，下面這行應該回傳 1（你自己）
select count(*) as admin_count from public.admin_users;
