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
  ['🌲 숲속의 쪽지', '누군가 당신을 몰래 지켜보고 있을지도 몰라요! 👀 주변을 잘 살펴보세요. 혹시 오늘따라 친절한 사람이 있지 않나요?'],
  ['🌲 윤D 다람쥐의 메모', '쉿! 도토리 숨기는 중입니다. 이건 저의 비상식량이에요. 아무에게도 알려주지 마세요! 🐿️🤫'],
  ['🌲 나무 밑 비밀', '나무에게 소원을 빌면 이루어진대요. 당신의 마니또도 지금 당신을 위해 작은 소원을 빌고 있을지도? 🌳'],
  ['🌲 숲지기의 TMI', '선물을 주는 사람보다 받는 사람이 더 설렌다는 소문이 있어요. 물론 주는 사람도 엄청 설렌대요! 🎁'],
  ['⛄ 눈 속의 편지', '눈사람이 웃고 있는 이유? 누군가에게 깜짝 선물을 받았대요! 역시 겨울엔 선물이 최고죠. ⛄'],
  ['⛄ 눈밭의 비밀', '눈싸움은 몰래 시작해야 제맛! 마니또에게도 깜짝 선물로 기습 공격을 해보세요. 🤫'],
  ['⛄ 꽁꽁 언 메모', '올해 가장 잘한 일 중 하나는 누군가의 하루를 조금 더 따뜻하게 만들어 준 일이 아닐까요? ❤️'],
  ['⛄ 눈사람의 고백', '사실 저도 마니또가 있어요! 누군지는 모르지만 매일 누군가 절 생각해 준다니 기분이 좋네요. 🥰'],
  ['❄️ 얼음 구멍 속 쪽지', '꽁꽁 언 얼음도 따뜻한 마음 앞에서는 녹는 법! 오늘 누군가에게 따뜻한 말 한마디 건네보세요. 🐟'],
  ['🏠 굴뚝의 비밀', '산타는 선물을 들키지 않으려고 굴뚝으로 들어간대요. 여러분도 마니또에게 들키지 않게 조심! 🎅'],
  ['🏠 산타의 휴가', '산타가 알려준 비밀! 선물은 가격보다 준비한 사람의 마음이 더 중요하대요. 🎁'],
  ['💡 가로등 아래 쪽지', '혹시 당신도 누군가의 산타인가요? 정체는 끝까지 비밀로! 남은 시간도 즐거운 마니또 되세요. 🎄']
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

/** 생일 정규화 → 월일 4자리 'MMDD'. 1208 · 228(=0228) · 991208 · 19991208 · 12-08 · 12월 8일 모두 인정 (잘못되면 '') */
function normBirth(v) {
  const str = String(v == null ? '' : v).trim(), g = str.match(/\d+/g) || [];
  let m, d;
  if (g.length >= 2 && /\D/.test(str)) { m = +g[g.length - 2] % 100; d = +g[g.length - 1]; }
  else { let x = g.join(''); if (x.length === 8) x = x.slice(4); else if (x.length === 6) x = x.slice(2); else if (x.length === 3) x = '0' + x;  // 엑셀이 앞자리 0을 지운 228 → 0228
    if (x.length !== 4) return ''; m = +x.slice(0, 2); d = +x.slice(2); }
  return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? String(m).padStart(2, '0') + String(d).padStart(2, '0') : '';
}
/** 저장된 생일과 비교: 예전에 6자리(YYMMDD)로 저장된 값도 뒤 4자리로 비교 */
function birthMatch(stored, input) { const s = String(stored || '').replace(/\D/g, ''); return !!s && !!input && s.slice(-4) === input; }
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
    const bi = cols.findIndex((c, k) => k > 0 && /^[\d.\-\/\s년월일]+$/.test(c) && /\D|^\d{3,4}$|^\d{6}$|^\d{8}$/.test(c) && normBirth(c));
    if (bi > 0) { birth = normBirth(cols[bi]); cols.splice(bi, 1); }
    cols = cols.filter((c, k) => k === 0 || c !== '');
    if (/^\d+$/.test(cols[0]) && cols.length >= 2 && !/^\d+$/.test(cols[1])) cols.shift();  // 엑셀 '연번' 칸까지 복사한 경우 (이름은 숫자가 아니므로)
    let name, dept, group;
    if (cols.length >= 3) [name, dept, group] = cols; else [name, group] = cols;
    dept = dept || ''; group = group || '본사';
    if (!name || name.length > 40 || group.length > 30 || dept.length > 40) throw Error(`${i + 1}번째 줄 참가자 정보가 잘못되었습니다.`);
    return { name, dept, group, birth };
  });
  // 동명이인: 표시 이름에 (부서)를 붙여 구분
  const cnt = new Map(); rows.forEach(r => cnt.set(r.name, (cnt.get(r.name) || 0) + 1));
  const seen = new Set(), nth = new Map();
  return rows.map((r, i) => {
    // 동명이인: 부서가 있으면 이름(부서), 없으면 이름(1)·이름(2) … (생일은 비밀번호라 표시하지 않음)
    let display = r.name;
    if (cnt.get(r.name) > 1) { const k = (nth.get(r.name) || 0) + 1; nth.set(r.name, k); display = r.dept ? `${r.name}(${r.dept})` : `${r.name}(${k})`; }
    if (seen.has(display)) { let k = 2; while (seen.has(`${display}${k}`)) k++; display = `${display}${k}`; }
    seen.add(display);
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
