-- 🎄 마니또 산타마을 v3 추가분 — 부서 로그인 · 공통미션 2개 각각 인증
-- schema.sql, schema_v2.sql 을 실행한 프로젝트에서: SQL Editor → New query → 이 파일 전체 붙여넣고 Run (여러 번 실행해도 안전)

-- 1) 부서 (이름 + 부서 + PIN 로그인)
alter table public.manitto_participants add column if not exists dept text;

-- 2) 미션 인증: 슬롯 0 = 개인미션, 1 = 공통미션①, 2 = 공통미션②
create table if not exists public.manitto_mission_subs (
  pid          text not null,
  slot         int  not null check (slot between 0 and 2),
  status       text not null,              -- pending / approved / rejected
  note         text,
  image_path   text,
  submitted_at timestamptz,
  reviewed_at  timestamptz,
  feedback     text,
  primary key (pid, slot)
);
alter table public.manitto_mission_subs enable row level security;
grant select, insert, update, delete on public.manitto_mission_subs to service_role;
