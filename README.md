# 🎄 마니또 산타마을 — 무료 배포판 (Vercel + Supabase)

원래 Render 유료 서버용이던 걸 **Vercel 무료 + Supabase 무료** 구조로 바꾼 버전입니다.
**카드를 등록하지 않으면 요금이 나갈 방법이 없습니다.** 무료 한도를 넘으면 청구되지 않고 서비스가 멈춥니다.

## 무엇이 바뀌었나
| 기능 | 원래 (Render) | 지금 |
|---|---|---|
| 화면 | server.js가 HTML 전달 | Vercel이 `public/` 정적 파일로 전달 |
| 추첨·미션 API | server.js | Vercel 함수 `api/` (주소는 동일) |
| 추첨 결과 저장 | 디스크 `event.json` | Supabase DB |
| 인증 사진 | 디스크 `evidence/` | Supabase Storage (비공개 버킷) |
| 실시간 이동 | WebSocket, 0.12초마다 | Supabase 함수 `village_sync`, **2.5초마다** (부드럽게 보간) |

- 실시간 이동은 무료 한도에 맞추려고 2.5초 간격으로 바꿨습니다. 다른 사람이 약간 늦게, 미끄러지듯 움직여 보입니다.
- 탭을 내려두면 동기화가 멈춰서 사용량을 아낍니다.



## v4.1 업데이트 (2026-12-02) — 생년월일 로그인
- **입장 방식**: 이름 + **생년월일 6자리**(예: 900315) + PIN 4자리. 부서 선택은 없앴어요.
- 명단에 생년월일이 **없어도** 돼요 → 처음 입장할 때 입력한 생일·PIN이 본인 정보로 등록되고, 다음부터는 둘 다 맞아야 입장해요.
- 명단에 생년월일이 **있으면** 그 생일과 맞아야 입장해요. 추첨 후에도 `/admin` → 🎂 생년월일 등록 칸에 `이름,생년월일`로 붙여넣어 추가할 수 있어요 (동명이인은 `이름,부서,생년월일`).
- 동명이인은 생일이 등록되기 전까지 `김연진(GeoAI사업)`처럼 괄호까지 입력하면 돼요(안내 문구가 떠요).
- `/admin` 명단 표의 **PIN·생일 초기화** 버튼이 이제 실제로 동작해요(기존엔 서버 기능이 빠져 있었어요).
- **DB 변경 없음**: `birth` 칸은 v2 SQL에 이미 있어요.

### v4.1 적용 방법
GitHub에 덮어쓰기: `public/index.html`, `public/admin.html`, `api/login.js`, `api/admin/[action].js`, `lib/manitto.js` → Vercel 자동 재배포

## v4 업데이트 (2026-12-02) — 3D 배경 아트 전면 리뉴얼 🎨
동숲풍 골든아워 크리스마스 마을로 3D 배경을 새로 만들었습니다. **게임 기능·좌표·서버 API·DB는 그대로**입니다.

- **index.html 하나에 모두 포함**: 렌더러(그림자·조명·빛 번짐·눈 내림)와 배경 아트(집·나무·광장·산책로·소품)가 `index.html` 안의 별도 `<script data-module=...>` 블록으로 들어 있어요
- **바뀐 파일**: `public/index.html` (렌더링 연결부와 Space 눈덩이 던지기만 수정. 로그인·우체통·쪽지·미션·룰렛 코드는 그대로)
- **서버 변경 없음**: `api/`, `lib/`, `supabase/` 는 손대지 않았습니다. SQL 다시 실행할 필요 없어요.
- **눈덩이(Space)**: 10m 안의 가장 가까운 참가자에게 눈덩이가 날아가요 (없으면 앞으로). 기존 `snow` 이벤트에 받는 사람만 실어 보내므로 v2 스키마 그대로 동작합니다.
- 느린 기기에서는 렌더 해상도를 자동으로 낮춰 조작감을 유지합니다.

### v4 적용 방법
1. GitHub에 `public/index.html` 하나만 덮어쓰기
2. Vercel 자동 재배포 → 끝 (환경변수·DB 그대로)

## v3 업데이트 (2026-12-01) — 실제 명단·미션 반영
- **로그인**: 이름 + **부서 선택** + PIN 4자리 (생일 대신 부서). 동명이인(김연진 2명)은 부서로 구분돼요.
- **명단 입력**: 엑셀 `명단` 시트에서 이름·부서·위치(·직급) 열을 그대로 복사해서 붙여넣기. 머리글·연번은 자동으로 건너뛰어요.
- **추첨**: 위치별 분리 추첨 → 본사(73) · 세종(10) · 부산(3) 각각 따로
- **개인미션 18개**: 엑셀 `미션` 시트 그대로, 4~5명씩 골고루 배정
- **공통미션 2개**: 캐리커처 · 노래 추천 — 개인미션과 **각각 따로 사진 인증** (1인당 3개)

### v3 적용 방법
1. Supabase → SQL Editor → `supabase/schema_v3.sql` 붙여넣고 **Run** (v2를 아직 안 했다면 `schema_v2.sql` 먼저)
2. GitHub에 덮어쓰기: `public/index.html`, `public/admin.html`, `api/` 폴더 전체, `lib/manitto.js`
3. `/admin`에서 **추첨 초기화** → 엑셀 명단 붙여넣기 → 위치별 분리 추첨 → 📋 안내문 복사 → 단체방

## v2 업데이트 (2026-11-26)
- **입장 방식**: 단체방에 공용 주소 하나만 올리면 각자 **이름 · 생일(월일 4자리) · PIN 4자리**로 입장해요. 첫 입장 때 정한 PIN이 본인 비밀번호가 되고, 5번 틀리면 10분 동안 잠겨요. PIN을 잊으면 `/admin` 명단 표에서 **PIN 초기화**를 누르면 돼요. 개인 링크도 그대로 쓸 수 있어요.
- **명단 형식**: `이름,소속,생일` (예: `홍길동,본사,0315`)
- **넓어진 맵**: 🎄 광장 · 🌲 눈 덮인 숲(북) · ⛄ 눈밭(동) · ❄️ 얼음 호수(서, 미끄러움) · 🏠 골목길(남)
- **숨겨진 쪽지 12개**: 나무 흔들기(E), 눈더미에 눈 뿌리기(Space), 눈사람·얼음 구멍·굴뚝·가로등. 내용은 `/admin` → 숨겨진 쪽지에서 작성하고, 초기화해도 남아요.
- **우체통**: 게시판 · 개인 편지 · 마니또에게 몰래 편지. 익명이어도 운영자는 보낸 사람을 확인하고 숨길 수 있어요.
- **뿅망치(F) · 눈 뿌리기(Space)**: 근처 사람에게 실시간으로 보여요 (최대 2.5초 지연)
- **룰렛**: 선물 상자를 열면 룰렛이 돌다가 마니또 이름에서 멈춰요 (결과는 추첨 때 이미 정해져 있어요)

### v2 적용 방법 (이미 v1을 쓰고 있다면)
1. Supabase → SQL Editor → `supabase/schema_v2.sql` 전체 붙여넣고 **Run** (여러 번 실행해도 안전)
2. GitHub에 바뀐 파일 덮어쓰기: `public/index.html`, `public/admin.html`, `api/` 폴더 전체(새 파일 `login.js`, `notes.js`, `letters.js` 포함), `lib/manitto.js`
3. Vercel이 자동으로 다시 배포해요. 환경변수는 그대로예요.

## 배포 순서 (약 15분)

### 1. Supabase (DB·사진 저장)
1. https://supabase.com 에서 **New project** (Free 플랜, 지역은 Seoul 추천)
2. 왼쪽 **SQL Editor** → New query → `supabase/schema.sql` 내용 전체 붙여넣기 → **Run**
3. **Project Settings → API Keys / Data API** 에서 아래 3개를 복사해 둡니다
   - Project URL (`https://xxxx.supabase.co`)
   - `anon` 또는 `publishable` 키 (공개용)
   - `service_role` 또는 `secret` 키 (**절대 공유 금지**)

### 2. GitHub
- 이 폴더의 **파일들을** 새 **비공개(Private)** 저장소에 올립니다. (`vercel.json`이 맨 위에 있어야 함)

### 3. Vercel
1. https://vercel.com → **Add New → Project** → 방금 만든 저장소 Import
2. Framework Preset은 **Other** 그대로
3. **Environment Variables**에 4개 입력

| 이름 | 값 |
|---|---|
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_ANON_KEY` | anon / publishable 키 |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret 키 |
| `MANITTO_ADMIN_KEY` | 운영자 비밀번호 (12자 이상 아무 문자열, 직접 정하기) |

4. **Deploy**

### 4. 확인
- `https://(배포주소)/api/health` → `{"ok":true,"created":false}` 나오면 성공
- `https://(배포주소)/admin` → `MANITTO_ADMIN_KEY` 입력 → 1~70 테스트 명단으로 추첨 → CSV 저장 → 개인 링크 개별 발송

## 무료 한도 (70명 동시 접속 기준 추정)
| 서비스 | 쓰는 곳 | 여유 |
|---|---|---|
| Vercel Hobby | 페이지·추첨·미션 API (가끔만 호출) | 월 함수 호출 100만 회 중 극히 일부 |
| Supabase Free | 위치 동기화 (1명당 2.5초에 1번) | 70명이 동시에 마을에 있어도 데이터 전송 약 120MB/시간 → 월 5GB면 약 40시간 |
| Supabase Storage | 인증 사진 (최대 2MB × 70장) | 1GB 안에 충분 |

## 주의
- **카드 등록하지 마세요.** (Vercel·Supabase 모두 카드 없이 무료 사용 가능)
- 한도를 넘으면 Vercel 계정 전체가 멈출 수 있습니다. 다른 프로젝트가 걱정되면 **마니또용 Vercel 계정을 따로** 만드세요.
- Supabase 무료 프로젝트는 **1주일간 사용이 없으면 일시정지**됩니다. 행사 직전에 대시보드에서 상태를 확인하세요.
- `SUPABASE_SERVICE_ROLE_KEY`와 `MANITTO_ADMIN_KEY`는 단체방 등에 절대 공유하지 마세요. 브라우저에는 anon 키만 전달되며, 이 키로는 테이블을 직접 읽을 수 없고 위치 동기화 함수만 부를 수 있습니다.
- 실명·사진을 받기 전 사내 개인정보·보안 담당자 확인을 권장합니다. 보안 감사를 받은 제품은 아닙니다.
- 행사 후 `/admin`의 초기화로 데이터·사진을 지우거나 Supabase 프로젝트를 삭제하세요.

## 구성 파일
- `public/index.html` — 3D 마을 게임 화면 (게임 로직·UI)
- (index.html 안) `village-renderer` 블록 — WebGL2 렌더러
- (index.html 안) `village-art` 블록 — 마을 3D 모델과 배치
- `public/admin.html` — 추첨·개별 초대장·미션 검토
- `api/` — Vercel 함수 (me, reveal, mission, health, admin/*)
- `lib/manitto.js` — 공용 로직 (추첨·검증·Supabase 연결)
- `supabase/schema.sql` — DB 테이블·위치 동기화 함수·사진 버킷
- `vercel.json` — 배포 설정 (/admin, /play 주소 연결)
