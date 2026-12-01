'use strict';
// 미션 인증: 슬롯 0 = 개인미션, 1·2 = 공통미션. 각각 사진 1장 + 내용
const crypto = require('node:crypto');
const { SLOT_LABEL, missionText, db, check, json, handler, body, findMe, missionStatus, parseImage, BUCKET } = require('../lib/manitto');

async function allSlots(sb, me) {
  const rows = (await sb.from('manitto_mission_subs').select('*').eq('pid', me.id).then(check)) || [];
  return [0, 1, 2].map(slot => ({ slot, title: SLOT_LABEL[slot], text: missionText(me, slot), ...missionStatus(rows.find(r => r.slot === slot)) }));
}

module.exports = handler(async (req, res) => {
  const { ev, me } = await findMe(req);
  if (!ev || !me) return json(res, 403, { error: '유효하지 않은 입장 정보입니다.' });
  const sb = db();
  if (req.method === 'GET') return json(res, 200, { missions: await allSlots(sb, me) });
  if (req.method !== 'POST') return json(res, 405, { error: '허용되지 않는 요청입니다.' });

  const b = body(req);
  const slot = Number(b.slot ?? 0);
  if (![0, 1, 2].includes(slot)) throw Error('미션 종류를 확인해주세요.');
  const cur = await sb.from('manitto_mission_subs').select('*').eq('pid', me.id).eq('slot', slot).maybeSingle().then(check);
  if (cur && cur.status !== 'rejected') return json(res, 409, { error: '이미 인증을 제출했어요. 반려된 경우에만 다시 낼 수 있어요.' });

  const note = typeof b.note === 'string' ? b.note.trim() : '';
  if (note.length < 3 || note.length > 500) throw Error('완료 내용은 3~500자로 적어주세요.');
  const img = parseImage(b.imageData || null);
  if (!img) throw Error('미션 인증 사진을 한 장 첨부해주세요.');

  const imagePath = crypto.randomBytes(24).toString('base64url') + '.' + img.ext;
  const up = await sb.storage.from(BUCKET).upload(imagePath, img.buffer, { contentType: img.type, upsert: false });
  if (up.error) throw Object.assign(Error('사진 저장 실패: ' + up.error.message), { status: 500 });

  const row = { pid: me.id, slot, status: 'pending', note, image_path: imagePath, submitted_at: new Date().toISOString(), reviewed_at: null, feedback: '' };
  const w = cur
    ? await sb.from('manitto_mission_subs').update(row).eq('pid', me.id).eq('slot', slot).eq('status', 'rejected').select('pid')
    : await sb.from('manitto_mission_subs').insert(row).select('pid');
  if (w.error || !w.data || !w.data.length) {
    await sb.storage.from(BUCKET).remove([imagePath]);
    return json(res, 409, { error: '이미 인증을 제출했어요. 반려된 경우에만 다시 낼 수 있어요.' });
  }
  if (cur && cur.image_path) await sb.storage.from(BUCKET).remove([cur.image_path]);
  json(res, 200, { slot, ...missionStatus(row), missions: await allSlots(sb, me) });
});
