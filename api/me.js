'use strict';
const { COMMON_MISSIONS, db, check, json, handler, findMe, missionStatus } = require('../lib/manitto');
module.exports = handler(async (req, res) => {
  if (req.method !== 'GET') return json(res, 405, { error: '허용되지 않는 요청입니다.' });
  const { ev, me } = await findMe(req);
  if (!ev || !me) return json(res, 403, { error: '유효하지 않은 입장 정보입니다.' });
  const sb = db();
  const [cnt, subs] = await Promise.all([
    sb.from('manitto_participants').select('id', { count: 'exact', head: true }),
    sb.from('manitto_mission_subs').select('*').eq('pid', me.id).then(check)
  ]);
  const statusBySlot = {};
  for (const slot of [0, 1, 2]) statusBySlot[slot] = missionStatus((subs || []).find(r => r.slot === slot));
  json(res, 200, {
    id: me.id, capacity: cnt.count || 70, name: me.name, group: me.grp, mission: me.mission, common: COMMON_MISSIONS,
    giftLimit: ev.gift_limit, status: statusBySlot[0], missionStatus: statusBySlot,
    // 브라우저가 Supabase 위치 동기화 함수만 부를 수 있는 공개용 키
    village: { url: process.env.SUPABASE_URL || '', key: process.env.SUPABASE_ANON_KEY || '' }
  });
});
