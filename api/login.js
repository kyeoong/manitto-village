'use strict';
// 공용 주소 입장: 이름 + 생년월일 + PIN 4자리.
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
  const name = String(b.name || '').trim().replace(/\s+/g, '');
  const birth = normBirth(b.birth);
  const pin = String(b.pin || '');
  if (!name || name.length > 40) throw Error('이름을 입력해주세요.');
  if (!birth) throw Error('생년월일을 6자리로 입력해주세요. (예: 900315)');
  if (!/^\d{4}$/.test(pin)) throw Error('PIN은 숫자 4자리로 입력해주세요.');
  if (!ev) return json(res, 403, { error: '아직 마니또 추첨 전이에요. 운영자 안내를 기다려주세요!' });

  const all = (await sb.from('manitto_participants').select('*').then(check)) || [];
  const exact = all.filter(p => String(p.name).replace(/\s+/g, '') === name);
  const people = exact.length ? exact : all.filter(p => baseName(p.name) === baseName(name));
  if (!people.length) return json(res, 403, { error: '명단에서 이름을 찾지 못했어요. 운영자에게 등록된 이름 그대로 입력해주세요.' });

  const now = Date.now(), locked = p => p.locked_until && new Date(p.locked_until).getTime() > now;
  if (people.every(locked)) return json(res, 429, { error: `여러 번 틀려서 잠깐 잠겼어요. ${LOCK_MIN}분 뒤 다시 시도하거나 운영자에게 문의하세요.` });

  // 1) 등록된 생일이 맞는 사람  2) 동명이인이 없고 생일이 아직 없으면 첫 입장 등록
  let me = people.find(p => !locked(p) && birthMatch(p.birth, birth));
  if (!me && people.length > 1 && people.some(p => !p.birth))
    return json(res, 409, { error: '같은 이름이 여러 명 있어요. 이름 뒤에 괄호까지 그대로 입력해주세요: ' + people.map(p => p.name).join(' / ') });
  if (!me && people.length === 1 && !people[0].birth && !locked(people[0])) me = people[0];

  const ok = me && (me.pin_hash ? checkPin(pin, me.pin_hash) : true);
  if (!ok) {
    for (const p of people) {
      const fail = (p.login_fail || 0) + 1;
      check(await sb.from('manitto_participants').update(fail >= MAX_FAIL
        ? { login_fail: 0, locked_until: new Date(now + LOCK_MIN * 60000).toISOString() }
        : { login_fail: fail }).eq('id', p.id));
    }
    const msg = me && me.pin_hash ? 'PIN이 맞지 않아요. 처음 입장할 때 정한 4자리를 입력해주세요.' : '이름이나 생년월일이 맞지 않아요.';
    return json(res, 403, { error: msg + ' (5번 틀리면 10분 동안 잠겨요)' });
  }

  const first = !me.pin_hash;
  const upd = { login_fail: 0, locked_until: null };
  if (first) upd.pin_hash = hashPin(pin);
  if (!me.birth) upd.birth = birth;
  check(await sb.from('manitto_participants').update(upd).eq('id', me.id));
  json(res, 200, { token: me.token, name: me.name, first });
});
