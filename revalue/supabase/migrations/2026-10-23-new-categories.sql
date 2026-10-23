-- ReValue: switch listings from the 5 old categories to the 15 new ones (2026-10-23).
--
-- Who runs it: whoever manages the Supabase project, once, right after pulling the
-- commit that adds this file. Supabase → SQL Editor → New query → paste → Run.
-- Until it runs, posting a listing fails, because the old rule only allows the 5 old names.
-- Safe to run more than once.

begin;

-- 1. Remove the old rule that allowed only 5 categories.
alter table public.listings drop constraint if exists listings_category_check;

-- 2. Move existing listings into the new categories.
update public.listings
set category = case
  when category = 'เสื้อผ้า' then 'เสื้อผ้าและแฟชั่น'
  when category = 'รองเท้า' then 'เสื้อผ้าและแฟชั่น'
  when category = 'หนังสือเรียน' then 'หนังสือและการศึกษา'
  when category = 'ไอที' then 'คอมพิวเตอร์และไอที'
  -- "ของใช้ในหอ" was a mix: electrical things go to เครื่องใช้ไฟฟ้า, the rest to เฟอร์นิเจอร์.
  when category = 'ของใช้ในหอ' and title ~ '(พัดลม|โคมไฟ|หม้อ|กาต้มน้ำ|ไมโครเวฟ|ตู้เย็น|ทีวี|ไดร์|เตารีด|ปลั๊ก)' then 'เครื่องใช้ไฟฟ้า'
  when category = 'ของใช้ในหอ' then 'เฟอร์นิเจอร์'
  else category
end
where category in ('เสื้อผ้า', 'รองเท้า', 'หนังสือเรียน', 'ไอที', 'ของใช้ในหอ');

-- 3. Allow only the 15 new categories (same list as CATEGORY_INFO in src/lib/listings.ts).
alter table public.listings add constraint listings_category_check check (category in (
  'โทรศัพท์และแท็บเล็ต', 'คอมพิวเตอร์และไอที', 'เกมและอุปกรณ์เกม', 'เสื้อผ้าและแฟชั่น', 'นาฬิกาและเครื่องประดับ',
  'เฟอร์นิเจอร์', 'เครื่องใช้ไฟฟ้า', 'รถยนต์และยานพาหนะ', 'เครื่องมือช่าง', 'หนังสือและการศึกษา',
  'กีฬาและออกกำลังกาย', 'กล้องและอุปกรณ์ถ่ายภาพ', 'เครื่องดนตรี', 'ของสะสมและของวินเทจ', 'แม่และเด็ก'
));

commit;

-- Check: every listing should now be in one of the 15 categories.
select category, count(*) from public.listings group by category order by count(*) desc;
