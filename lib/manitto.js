'use strict';
/** 공용 로직: Supabase 연결, 응답 헬퍼, 검증. (Vercel 함수에서 require) */
const crypto = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');

const MISSIONS = [
  "마니또의 New 별명을 지어주세요!\n12월 31일, 마니또의 새로운 별명 기회가\n 윤#님 동의하에!!",
  "마니또와 산책 & 커피 한 잔 해주세요!\n가볍게 걷기만 해도, 커피 한 잔만 해도\n 모두 인정!!",
  "마니또와의 공통점을 찾아주세요!\n대화 속에 숨어 있는 우리만의 공통점\n 친해질 절호의 기회!!",
  "마니또와 친해지기 챌린지를 해주세요!\n간단한 것도 좋아요, 둘만의 챌린지\n 렛츠고!!",
  "마니또의 칭찬 포인트를 찾아주세요!\n칭찬 1가지를 익명 쪽지에 담아서\n 몰래 전달!!",
  "마니또 이름으로 3행시를 지어서 전달 해주세요!\n이름 세 글자에 담는 진심 한 줄\n 센스 발휘!!",
  "마니또와의 공통점을 알아내주세요!\n취미, 음식, 고향 뭐든지 하나만\n 찾으면 성공!!",
  "마니또의 최애 간식을 알아내서 선물해주세요!\n자연스러운 대화 속에서 슬쩍\n 알아내기만 해도 성공!!",
  "마니또와 탕비실 수다를 떨어주세요!\n커피 타는 3분 동안의 짧은 대화\n 짧아도 OK!!",
  "마니또의 MBTI를 알아내주세요!\n대놓고 묻기 말고 자연스럽게\n 추리력 발휘!!",
  "마니또의 혈액형을 알아내주세요!\n티 나지 않게, 대화 속에서 슬쩍\n 들키면 안 돼요!!",
  "마니또의 고향을 알아내주세요!\n고향 이야기로 시작하는 스몰토크\n 대화의 물꼬 트기!!",
  "마니또 자리에 간식을 몰래 두고 와주세요!\n자리 비운 틈을 노려 조용히\n 들키지 않게!!",
  "마니또에게 맛집을 추천받아주세요!\n추천받은 맛집은 캡처해서 인증\n 다음 점심 메뉴 확정!!",
  "마니또와 코인노래방에 가주세요!\n한 곡이라도 같이 부르면\n 미션 성공!!",
  "고생한 마니또와 고민상담!\n요즘 힘들었던 점을 살짝 물어보고\n 따뜻한 위로 한마디!!",
  "마니또의 이상형을 알아내주세요!\n연예인·유명인 중에서 딱 한 명\n 의외의 대답 기대!!",
  "마니또의 크리스마스를 알아내주세요!\n12월 25일, 마니또는 어디서 무엇을?\n 자연스럽게 근황 토크!!"
];
// 공통미션 (전원 동일, 각각 사진 인증)
const COMMON_MISSIONS = [
  "마니또의 캐리커처를 귀엽게 그려주세요!\n12월 안에 포스트잇에 그려서 책상에 붙여주세요! 그림 실력은 상관없음!!",
  "마니또에게 어울리는 노래를 추천해주세요!\n노래 한 곡과 함께 응원 한마디까지!!"
];
const SLOT_LABEL = ['🎯 개인 미션', '🎨 공통 미션 ①', '🎵 공통 미션 ②'];

// 숨겨진 쪽지 기본 내용 (운영자가 /admin 에서 바꾸기 전까지 사용)
const NOTE_COUNT = 12;
const DEFAULT_NOTES = [
  ['🌲 숲속 첫 번째 쪽지', '이 숲의 나무들은 사실 매일 밤 몰래 키를 재고 있대요. 가장 큰 나무가 되면 꼭대기에 별을 달 수 있거든요. 오늘 하루도 조금씩 자란 당신처럼요.'],
  ['🌲 다람쥐의 메모', '도토리를 숨긴 곳을 또 까먹었어요… 혹시 찾으면 반만 드세요. 나머지 반은 내일의 나를 위해!'],
  ['🌲 나무 밑 비밀', '올해 제일 잘한 일 하나만 떠올려 보세요. 작아도 괜찮아요. 그걸 해낸 건 바로 당신이니까요.'],
  ['🌲 숲지기의 TMI', '산타마을 숲에는 나무가 꽤 많아요. 쪽지는 그중 몇 그루에만 숨어 있어요. 다 흔들어 본 당신, 체력 인정!'],
  ['⛄ 눈 속의 편지', '눈은 차갑지만, 눈사람은 늘 웃고 있죠. 힘든 날에도 웃음을 지켜준 동료에게 오늘 고맙다고 말해보는 건 어때요?'],
  ['⛄ 눈밭 TMI', '눈뭉치를 가장 멀리 던지는 비법: 힘보다 각도! …라고 산타가 말했지만 산타는 썰매만 타요.'],
  ['⛄ 꽁꽁 언 메모', '올해 마지막 달, 수고 많았어요. 내년의 당신에게 한 줄 남긴다면 뭐라고 쓸 건가요?'],
  ['⛄ 눈사람의 고백', '사실 저… 당근 코 말고 귤 코가 더 좋아요. 다들 비밀로 해주세요.'],
  ['❄️ 얼음 구멍 속 쪽지', '호수 아래 물고기들은 겨울에도 천천히 헤엄친대요. 서두르지 않아도 괜찮아요. 우리도 각자의 속도로!'],
  ['🏠 굴뚝 쪽지 ①', '산타가 굴뚝으로 들어오는 이유: 현관 비밀번호를 몰라서. (진짜예요)'],
  ['🏠 굴뚝 쪽지 ②', '이 마을에서 가장 따뜻한 곳은 벽난로가 아니라, 서로를 챙기는 마음이 모인 곳이래요.'],
  ['💡 가로등 아래 쪽지', '12개를 다 찾았다면 당신은 진정한 산타마을 탐험가! 마니또에게도 오늘 작은 빛이 되어주세요 ✨']
];
const MAX_IMAGE = 2 * 1024 * 1024;
const BUCKET = 'evidence';

let client = null;
function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw Object.assign(Error('서버 환경변수(SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)가 설정되지 않았습니다.'), { status: 500 });
  if (!client) client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}
function check(result) { if (result.error) throw Object.assign(Error('DB 오류: ' + result.error.message), { status: 500 }); return result.data; }

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.end(JSON.stringify(data));
}
/** 핸들러 감싸기: 에러를 JSON으로 */
function handler(fn) {
  return async (req, res) => {
    try { await fn(req, res); }
    catch (e) { json(res, e.status || 400, { error: e.message || '요청 처리 중 오류가 발생했습니다.' }); }
  };
}
function body(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b || '{}'); } catch { throw Error('JSON 형식을 확인해주세요.'); } }
  return b && typeof b === 'object' ? b : {};
}

function newToken() { return crypto.randomBytes(24).toString('base64url'); }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; --i) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function cycle(people) {
  if (people.length < 2) throw Error('분리 추첨은 소속별 최소 2명이어야 합니다.');
  // 본인 제외 + 동명이인끼리는 서로 배정되지 않도록 섞기를 반복
  for (let t = 0; t < 5000; t++) {
    const a = shuffle(people);
    if (a.every((p, i) => baseName(p.name) !== baseName(a[(i + 1) % a.length].name)))
      return a.map((p, i) => [p.id, a[(i + 1) % a.length].id]);
  }
  throw Error('동명이인이 너무 많아 서로 겹치지 않게 배정할 수 없어요. (' + (people[0] && people[0].group) + ')');
}

/** 생년월일 정규화: 900315 · 19900315 · 1990-03-15 · 90.03.15 → 'YYMMDD' (잘못되면 '') */
function normBirth(v) {
  let d = String(v == null ? '' : v).replace(/[년월]/g, '-').replace(/일/g, '').replace(/[^\d]/g, '');
  if (d.length === 8) d = d.slice(2); if (d.length !== 6) return '';
  const m = +d.slice(2, 4), day = +d.slice(4, 6);
  return m >= 1 && m <= 12 && day >= 1 && day <= 31 ? d : '';
}
/** 저장된 생일과 비교 (예전 v2의 4자리 MMDD 저장값도 인정) */
function birthMatch(stored, input) { stored = String(stored || ''); if (!stored || !input) return false; return stored.length === 4 ? input.slice(2) === stored : stored === input; }
function validBirth(b) { if (!/^\d{4}$/.test(b)) return false; const m = +b.slice(0, 2), d = +b.slice(2); return m >= 1 && m <= 12 && d >= 1 && d <= 31; }
function hashPin(pin) { const salt = crypto.randomBytes(12).toString('hex'); return salt + ':' + crypto.scryptSync(pin, salt, 32).toString('hex'); }
function checkPin(pin, stored) {
  const [salt, hash] = String(stored || '').split(':'); if (!salt || !hash) return false;
  const a = crypto.scryptSync(pin, salt, 32), b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// 이름 비교용: "김연진(GeoAI사업)" → "김연진"
function baseName(n) { return String(n).replace(/\s*[\(\[（].*$/, '').replace(/\s+/g, ''); }
function parseRoster(raw) {
  if (typeof raw !== 'string' || raw.length > 24000) throw Error('명단이 너무 깁니다.');
  const lines = raw.split(/\r?\n/).map(x => x.trim()).filter(Boolean)
    .filter(l => !/(^|[,\t|])\s*(이름|성명)\s*([,\t|]|$)/.test(l));   // 엑셀 머리글 줄은 건너뜀
  if (lines.length < 3 || lines.length > 150) throw Error('3~150명을 입력해주세요.');
  const rows = lines.map((line, i) => {
    let cols = line.split(/[,\t|]/).map(x => x.trim());
    // 생년월일 칸(900315 · 1990-03-15 등)은 어느 위치에 있어도 따로 떼어냄
    let birth = '';
    const bi = cols.findIndex((c, k) => k > 0 && /^[\d.\-\/\s년월일]+$/.test(c) && /\D|^\d{6}$|^\d{8}$/.test(c) && normBirth(c));
    if (bi > 0) { birth = normBirth(cols[bi]); cols.splice(bi, 1); }
    cols = cols.filter((c, k) => k === 0 || c !== '');
    if (/^\d+$/.test(cols[0]) && cols.length >= 4) cols.shift();  // 엑셀 '연번' 칸까지 복사한 경우
    let name, dept, group;
    if (cols.length >= 3) [name, dept, group] = cols; else [name, group] = cols;
    dept = dept || ''; group = group || '본사';
    if (!name || name.length > 40 || group.length > 30 || dept.length > 40) throw Error(`${i + 1}번째 줄 참가자 정보가 잘못되었습니다.`);
    return { name, dept, group, birth };
  });
  // 동명이인: 표시 이름에 (부서)를 붙여 구분
  const cnt = new Map(); rows.forEach(r => cnt.set(r.name, (cnt.get(r.name) || 0) + 1));
  const seen = new Set();
  return rows.map((r, i) => {
    const display = cnt.get(r.name) > 1 ? `${r.name}(${r.dept || r.group})` : r.name;
    const key = `${display}::${r.group}`;
    if (seen.has(key)) throw Error(`중복된 참가자: ${display} (${r.group}) — 부서까지 같은 동명이인은 이름 뒤에 구분자를 붙여주세요.`);
    seen.add(key);
    return { id: String(i + 1), name: display, dept: r.dept, group: r.group, birth: r.birth, token: newToken() };
  });
}
// 개인미션 골고루 분배: 18개를 섞어서 차례로 돌림
function spreadMissions(n) {
  const out = [];
  while (out.length < n) out.push(...shuffle(MISSIONS));
  return shuffle(out.slice(0, n));
}

function adminOk(req) {
  const ADMIN_KEY = process.env.MANITTO_ADMIN_KEY || '';
  if (ADMIN_KEY.length < 12) throw Object.assign(Error('서버에 MANITTO_ADMIN_KEY(12자 이상)가 설정되지 않았습니다.'), { status: 500 });
  const v = req.headers['x-admin-key'] || '';
  return typeof v === 'string' && v.length === ADMIN_KEY.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(ADMIN_KEY));
}

function origin(req) {
  const base = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
  if (base) return base;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000');
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${local ? 'http' : 'https'}://${host}`;
}

function missionStatus(row) {
  return row && row.status
    ? { status: row.status, note: row.note, hasImage: !!row.image_path, submittedAt: row.submitted_at, reviewedAt: row.reviewed_at || null, feedback: row.feedback || '' }
    : { status: 'not_submitted' };
}
function missionText(p, slot) { return slot === 0 ? p.mission : COMMON_MISSIONS[slot - 1]; }

function parseImage(str) {
  if (!str) return null;
  if (typeof str !== 'string') throw Error('사진 형식을 확인해주세요.');
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(str);
  if (!m) throw Error('사진은 JPG, PNG 또는 WebP만 가능합니다.');
  if (m[2].length > MAX_IMAGE * 1.4 + 10) throw Error('사진은 2MB 이하만 업로드할 수 있어요.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_IMAGE || buf.length === 0) throw Error('사진은 2MB 이하만 업로드할 수 있어요.');
  const isPNG = buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJPG = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWEBP = buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
  if ((m[1] === 'png' && !isPNG) || (m[1] === 'jpeg' && !isJPG) || (m[1] === 'webp' && !isWEBP)) throw Error('사진 파일 내용이 잘못되었습니다.');
  return { buffer: buf, ext: m[1] === 'jpeg' ? 'jpg' : m[1], type: 'image/' + m[1] };
}

/** 토큰으로 본인 조회 */
async function findMe(req) {
  const token = String((req.query && req.query.token) || '');
  if (!token || token.length > 100) return { ev: null, me: null };
  const sb = db();
  const [ev, me] = await Promise.all([
    sb.from('manitto_event').select('*').eq('id', 1).maybeSingle().then(check),
    sb.from('manitto_participants').select('*').eq('token', token).maybeSingle().then(check)
  ]);
  return { ev, me };
}

module.exports = { normBirth, birthMatch, baseName, spreadMissions, COMMON_MISSIONS, SLOT_LABEL, missionText, shuffle, validBirth, hashPin, checkPin, NOTE_COUNT, DEFAULT_NOTES, MISSIONS, BUCKET, db, check, json, handler, body, cycle, parseRoster, adminOk, origin, missionStatus, parseImage, findMe, newToken };
