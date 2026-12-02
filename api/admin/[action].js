'use strict';
const { normBirth, baseName, SLOT_LABEL, missionText, spreadMissions, NOTE_COUNT, DEFAULT_NOTES, MISSIONS, BUCKET, db, check, json, handler, body, cycle, parseRoster, adminOk, origin, missionStatus } = require('../../lib/manitto');
const crypto = require('node:crypto');

async function loadAll(sb) {
  const [ev, people] = await Promise.all([
    sb.from('manitto_event').select('*').eq('id', 1).maybeSingle().then(check),
    sb.from('manitto_participants').select('*').order('seq').then(check)
  ]);
  return { ev, people: people || [] };
}
function publicEvent(ev, people, req) {
  return {
    eventName: ev.event_name, groupMode: ev.group_mode, createdAt: ev.created_at, participantCount: people.length, giftLimit: ev.gift_limit,
    entryUrl: origin(req) + '/',
    roster: people.map(p => ({ id: p.id, name: p.name, group: p.grp, dept: p.dept || '', pinSet: !!p.pin_hash, birthSet: !!p.birth, link: origin(req) + '/index.html?token=' + encodeURIComponent(p.token) }))
  };
}
async function clearEvidence(sb) {
  for (;;) {
    const list = await sb.storage.from(BUCKET).list('', { limit: 1000 });
    if (list.error) throw Object.assign(Error('사진 목록 조회 실패: ' + list.error.message), { status: 500 });
    const names = (list.data || []).map(f => f.name).filter(n => /^[A-Za-z0-9_-]{32}\.(png|jpg|webp)$/.test(n));
    if (!names.length) return;
    const rm = await sb.storage.from(BUCKET).remove(names);
    if (rm.error) throw Object.assign(Error('사진 삭제 실패: ' + rm.error.message), { status: 500 });
  }
}

module.exports = handler(async (req, res) => {
  if (!adminOk(req)) return json(res, 401, { error: '운영자 인증번호가 올바르지 않습니다.' });
  const action = String(req.query.action || '');
  const sb = db();

  if (action === 'event' && req.method === 'GET') {
    const { ev, people } = await loadAll(sb);
    return json(res, 200, { event: ev ? publicEvent(ev, people, req) : null });
  }

  if (action === 'create' && req.method === 'POST') {
    const existing = await sb.from('manitto_event').select('id').eq('id', 1).maybeSingle().then(check);
    if (existing) return json(res, 409, { error: '이미 추첨이 진행되었습니다. 초기화 전까지 재추첨할 수 없습니다.' });
    const b = body(req);
    const participants = parseRoster(b.roster || '');
    const groupMode = b.groupMode === 'separate' ? 'separate' : 'all';
    let pairs = [];
    if (groupMode === 'separate') {
      const groups = new Map();
      for (const p of participants) { if (!groups.has(p.group)) groups.set(p.group, []); groups.get(p.group).push(p); }
      for (const set of groups.values()) pairs.push(...cycle(set));
    } else pairs = cycle(participants);
    const assigned = new Map(pairs);
    const spread = spreadMissions(participants.length);
    const rows = participants.map((p, i) => ({
      id: p.id, seq: i + 1, name: p.name, grp: p.group, dept: p.dept || null, birth: p.birth || null, token: p.token,
      recipient_id: assigned.get(p.id), mission: spread[i]
    }));
    // 행사 행을 먼저 넣어 중복 추첨을 막고(기본키 id=1), 실패하면 되돌림
    const evIns = await sb.from('manitto_event')
      .insert({ id: 1, event_name: String(b.eventName || '2026 마니또 월드').slice(0, 80), group_mode: groupMode, gift_limit: 15000 })
      .select('*').single();
    if (evIns.error) return json(res, 409, { error: '이미 추첨이 진행되었습니다. 초기화 전까지 재추첨할 수 없습니다.' });
    const pIns = await sb.from('manitto_participants').insert(rows);
    if (pIns.error) {
      await sb.from('manitto_participants').delete().neq('id', '');
      await sb.from('manitto_event').delete().eq('id', 1);
      throw Object.assign(Error('참가자 저장 실패: ' + pIns.error.message), { status: 500 });
    }
    await sb.from('village_positions').delete().neq('pid', '');
    const { people } = await loadAll(sb);
    return json(res, 200, { event: publicEvent(evIns.data, people, req) });
  }

  // 숨겨진 쪽지 내용 (행사와 무관하게 미리 작성 가능, 초기화해도 유지)
  if (action === 'notes' && req.method === 'GET') {
    const [rows, people] = await Promise.all([
      sb.from('manitto_notes').select('*').then(check),
      sb.from('manitto_participants').select('name,found_notes').then(check)
    ]);
    const custom = new Map((rows || []).map(r => [r.seq, r]));
    const notes = Array.from({ length: NOTE_COUNT }, (_, i) => {
      const c = custom.get(i + 1), d = DEFAULT_NOTES[i];
      return { seq: i + 1, title: c ? c.title : d[0], body: c ? c.body : d[1], custom: !!c };
    });
    const ranking = (people || []).map(p => ({ name: p.name, count: (p.found_notes || []).length }))
      .filter(p => p.count > 0).sort((a, b) => b.count - a.count).slice(0, 10);
    return json(res, 200, { notes, ranking });
  }
  if (action === 'notes' && req.method === 'POST') {
    const list = Array.isArray(body(req).notes) ? body(req).notes : [];
    const rows = [];
    for (const n of list) {
      const seq = Number(n.seq), title = String(n.title || '').trim(), text = String(n.body || '').trim();
      if (!Number.isInteger(seq) || seq < 1 || seq > NOTE_COUNT) continue;
      if (!title || title.length > 40) throw Error(seq + '번 쪽지 제목은 1~40자로 써주세요.');
      if (!text || text.length > 600) throw Error(seq + '번 쪽지 내용은 1~600자로 써주세요.');
      rows.push({ seq, title, body: text });
    }
    if (rows.length) check(await sb.from('manitto_notes').upsert(rows, { onConflict: 'seq' }));
    return json(res, 200, { ok: true, saved: rows.length });
  }

  // 우체통 편지 확인 (익명이어도 운영자는 보낸 사람 확인 가능)
  if (action === 'letters' && req.method === 'GET') {
    const [letters, people] = await Promise.all([
      sb.from('manitto_letters').select('*').order('id', { ascending: false }).limit(300).then(check),
      sb.from('manitto_participants').select('id,name').then(check)
    ]);
    const names = new Map((people || []).map(p => [p.id, p.name]));
    return json(res, 200, { letters: (letters || []).map(l => ({
      id: l.id, kind: l.kind, from: names.get(l.sender_id) || '?', to: l.recipient_id ? (names.get(l.recipient_id) || '?') : '게시판',
      anonymous: l.anonymous, body: l.body, at: l.created_at, hidden: l.hidden
    })) });
  }
  if (action === 'letter-hide' && req.method === 'POST') {
    const b = body(req);
    check(await sb.from('manitto_letters').update({ hidden: !!b.hidden }).eq('id', Number(b.id)));
    return json(res, 200, { ok: true });
  }

  if (action === 'delete' && req.method === 'POST') {
    const b = body(req);
    if (b.confirm !== '초기화') throw Error('초기화 확인 문구가 일치하지 않습니다.');
    await clearEvidence(sb);
    check(await sb.from('village_positions').delete().neq('pid', ''));
    check(await sb.from('village_events').delete().gte('id', 0));
    check(await sb.from('manitto_letters').delete().gte('id', 0));
    check(await sb.from('manitto_mission_subs').delete().neq('pid', ''));
    check(await sb.from('manitto_participants').delete().neq('id', ''));
    check(await sb.from('manitto_event').delete().eq('id', 1));
    return json(res, 200, { ok: true });
  }

  const { ev, people } = await loadAll(sb);
  if (!ev) return json(res, 404, { error: '먼저 마니또 추첨을 진행해주세요.' });
  const byId = new Map(people.map(p => [p.id, p]));

  // 입장 정보 초기화: PIN·생년월일을 지워 다음 입장 때 새로 등록
  if (action === 'pin-reset' && req.method === 'POST') {
    const p = byId.get(String(body(req).id || ''));
    if (!p) throw Error('참가자를 찾지 못했어요.');
    check(await sb.from('manitto_participants').update({ pin_hash: null, birth: null, login_fail: 0, locked_until: null }).eq('id', p.id));
    return json(res, 200, { ok: true });
  }
  // 추첨 후 생년월일 등록: "이름,생년월일" 또는 "이름,부서,생년월일" 줄 단위
  if (action === 'births' && req.method === 'POST') {
    const raw = String(body(req).lines || ''); if (raw.length > 24000) throw Error('너무 깁니다.');
    let updated = 0; const missing = [];
    for (const line of raw.split(/\r?\n/).map(x => x.trim()).filter(Boolean)) {
      const cols = line.split(/[,\t|]/).map(x => x.trim()).filter(Boolean);
      const bi = cols.findIndex((c, k) => k > 0 && normBirth(c)); if (bi < 0) { if (!/이름|성명/.test(line)) missing.push(line + ' (생년월일 없음)'); continue; }
      const birth = normBirth(cols[bi]), name = cols[0].replace(/\s+/g, ''), dept = cols.find((c, k) => k > 0 && k !== bi) || '';
      let cand = people.filter(p => p.name.replace(/\s+/g, '') === name);
      if (!cand.length) cand = people.filter(p => baseName(p.name) === baseName(name));
      if (cand.length > 1 && dept) cand = cand.filter(p => (p.dept || '') === dept || (p.grp || '') === dept);
      if (cand.length !== 1) { missing.push(cols[0] + (cand.length ? ' (동명이인: 부서도 적어주세요)' : ' (명단에 없음)')); continue; }
      check(await sb.from('manitto_participants').update({ birth }).eq('id', cand[0].id)); updated++;
    }
    return json(res, 200, { updated, missing });
  }

  if (action === 'matches' && req.method === 'GET')
    return json(res, 200, { matches: people.map(x => ({ name: x.name, group: x.grp, recipient: byId.get(x.recipient_id)?.name || '오류' })) });

  if (action === 'missions' && req.method === 'GET') {
    const subs = (await sb.from('manitto_mission_subs').select('*').then(check)) || [];
    const order = { pending: 0, rejected: 1, approved: 2 };
    const submissions = subs.filter(x => byId.has(x.pid)).map(x => {
      const p = byId.get(x.pid);
      return { id: x.pid + ':' + x.slot, name: p.name, group: p.grp, slot: x.slot,
        mission: SLOT_LABEL[x.slot] + ' · ' + String(missionText(p, x.slot)).split('\n')[0],
        ...missionStatus(x), imageId: x.image_path || null };
    }).sort((a, b) => (order[a.status] - order[b.status]) || a.slot - b.slot);
    const per = [0, 1, 2].map(slot => {
      const rows = subs.filter(x => x.slot === slot);
      return { label: SLOT_LABEL[slot], submitted: rows.length, approved: rows.filter(x => x.status === 'approved').length, pending: rows.filter(x => x.status === 'pending').length };
    });
    return json(res, 200, { submissions, perSlot: per, total: people.length,
      stats: { all: people.length, pending: subs.filter(x => x.status === 'pending').length, approved: subs.filter(x => x.status === 'approved').length, rejected: subs.filter(x => x.status === 'rejected').length, none: people.length * 3 - subs.length } });
  }

  if (action === 'review' && req.method === 'POST') {
    const b = body(req);
    const [pid, slotRaw] = String(b.id || '').split(':'), slot = Number(slotRaw);
    if (!byId.has(pid) || ![0, 1, 2].includes(slot)) throw Error('해당 인증을 찾을 수 없습니다.');
    if (!['approved', 'rejected'].includes(b.status)) throw Error('승인 또는 반려 중 선택해주세요.');
    const upd = await sb.from('manitto_mission_subs')
      .update({ status: b.status, reviewed_at: new Date().toISOString(), feedback: String(b.feedback || '').slice(0, 250) })
      .eq('pid', pid).eq('slot', slot).select('pid').then(check);
    if (!upd || !upd.length) throw Error('해당 인증을 찾을 수 없습니다.');
    return json(res, 200, { ok: true });
  }

  if (action === 'evidence' && req.method === 'GET') {
    const id = String(req.query.id || '');
    const owned = id && (await sb.from('manitto_mission_subs').select('pid').eq('image_path', id).then(check)).length;
    if (!/^[A-Za-z0-9_-]{32}\.(png|jpg|webp)$/.test(id) || !owned)
      return json(res, 404, { error: '인증 사진을 찾지 못했어요.' });
    const dl = await sb.storage.from(BUCKET).download(id);
    if (dl.error || !dl.data) return json(res, 404, { error: '사진이 없습니다.' });
    const buf = Buffer.from(await dl.data.arrayBuffer());
    res.statusCode = 200;
    res.setHeader('Content-Type', id.endsWith('.png') ? 'image/png' : id.endsWith('.jpg') ? 'image/jpeg' : 'image/webp');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.end(buf);
  }

  return json(res, 404, { error: '없는 기능입니다.' });
});
