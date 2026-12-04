'use strict';
// 공용 주소 입장: 이름 + 생일 4자리(월일) + PIN 4자리.
//  - 동명이인은 부서를 이름 앞에 붙여 입력 (예: GEO김연진, 지정부김연진)
//  - 운영자가 명단에 생년월일을 넣었다면 그 생일과 맞아야 입장
//  - 생년월일이 아직 없으면 첫 입장 때 입력한 생일과 PIN이 본인 정보로 등록돼요
// GET = 입장 가능 여부, POST = 입장
const { baseName, normBirth, birthMatch, db, check, json, handler, body, hashPin, checkPin } = require('../lib/manitto');
const MAX_FAIL = 5, LOCK_MIN = 10;

module.exports = handler(async (req, res) => {
  const sb = db();
  const ev = await sb.from('manitto_event').select('id').eq('id', 1).maybeSingle().then(check);
  if (req.method === 'GET') return json(res, 200, { ready: !!ev, mode: 'birth', depts: [] });
  if (req.method !== 'POST') return json(res, 405, { error: '허용되지 않는 요청입니다.' });

  const b = body(req);
  const lc = v => String(v || '').replace(/\s+/g, '').toLowerCase();
  const name = String(b.name || '').trim().replace(/\s+/g, '');
  const birth = normBirth(b.birth);
  const pin = String(b.pin || '');
  if (!name || name.length > 40) throw Error('이름을 입력해주세요.');
  if (!birth) throw Error('생일을 월일 4자리로 입력해주세요. (예: 1208)');
  if (!/^\d{4}$/.test(pin)) throw Error('PIN은 숫자 4자리로 입력해주세요.');
  if (!ev) return json(res, 403, { error: '아직 마니또 추첨 전이에요. 운영자 안내를 기다려주세요!' });

  const all = (await sb.from('manitto_participants').select('*').then(check)) || [];
  const key = lc(name);
  let people = all.filter(p => lc(p.name) === key);
  if (!people.length) {
    // '부서+이름' 입력 (GEO김연진 → 부서에 'geo'가 들어간 김연진)
    people = all.filter(p => {
      const bn = lc(baseName(p.name)); if (key === bn || !key.endsWith(bn)) return false;
      const pre = key.slice(0, key.length - bn.length), tags = [p.dept, p.grp, (String(p.name).match(/[\(\[（]([^\)\]）]*)/) || [])[1]].map(lc).filter(Boolean);
      // 줄임말도 인정: 지정부 → 지능정보사업(부), GEO → GeoAI사업
      const p2 = pre.replace(/(사업부|사업|부|팀)$/, ''), seq = (q, t) => { let i = 0; for (const ch of t) { if (ch === q[i]) i++; if (i === q.length) return true; } return false; };
      return tags.some(t => t.includes(pre) || pre.includes(t) || (p2.length >= 2 && seq(p2, t)));
    });
  }
  if (!people.length) people = all.filter(p => lc(baseName(p.name)) === lc(baseName(name)));
  // 명단 이름에 접두어가 붙은 경우(GEO김연진·지정부김연진) 그냥 '김연진'으로 입력해도 찾기 → 생일로 구분
  if (!people.length && key.length >= 2) people = all.filter(p => lc(baseName(p.name)).endsWith(key));
  if (!people.length) return json(res, 403, { error: '명단에서 이름을 찾지 못했어요. 운영자에게 등록된 이름 그대로 입력해주세요.' });

  const now = Date.now(), locked = p => p.locked_until && new Date(p.locked_until).getTime() > now;
  if (people.every(locked)) return json(res, 429, { error: `여러 번 틀려서 잠깐 잠겼어요. ${LOCK_MIN}분 뒤 다시 시도하거나 운영자에게 문의하세요.` });

  // 1) 등록된 생일이 맞는 사람  2) 동명이인이 없고 생일이 아직 없으면 첫 입장 등록
  let me = people.find(p => !locked(p) && birthMatch(p.birth, birth));
  if (!me && people.length > 1 && people.some(p => !p.birth))
    return json(res, 409, { error: '같은 이름이 여러 명 있어요. 부서를 이름 앞에 붙여 입력해주세요.' });
  if (!me && people.length === 1 && !people[0].birth && !locked(people[0])) me = people[0];

  const ok = me && (me.pin_hash ? checkPin(pin, me.pin_hash) : true);
  if (!ok) {
    for (const p of people) {
      const fail = (p.login_fail || 0) + 1;
      check(await sb.from('manitto_participants').update(fail >= MAX_FAIL
        ? { login_fail: 0, locked_until: new Date(now + LOCK_MIN * 60000).toISOString() }
        : { login_fail: fail }).eq('id', p.id));
    }
    const msg = me && me.pin_hash ? 'PIN이 맞지 않아요. 처음 입장할 때 정한 4자리를 입력해주세요.' : '이름이나 생일이 맞지 않아요.';
    return json(res, 403, { error: msg + ' (5번 틀리면 10분 동안 잠겨요)' });
  }

  const first = !me.pin_hash;
  const upd = { login_fail: 0, locked_until: null };
  if (first) upd.pin_hash = hashPin(pin);
  if (!me.birth) upd.birth = birth;
  check(await sb.from('manitto_participants').update(upd).eq('id', me.id));
  json(res, 200, { token: me.token, name: me.name, first });
});
