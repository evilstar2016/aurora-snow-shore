import { segmentClip } from './collision.js';

export const VIEWS = ['auto', 'first', 'back', 'front'];
export const VIEW_NAMES = { auto: '自动跟随', first: '第一人称', back: '背后', front: '正面自拍' };

const dir = (yaw, pitch) => ({
  x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch),
});

/** 返回 {pos, look}；纯计算，渲染层与测试共用。solids 用于第三人称防穿墙。 */
export function cameraPose(game, solids) {
  const p = game.player, c = game.cam;
  if (game.pose?.kind === 'drive') {
    const s = game.sub;
    const f = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
    if (s.view === 'cockpit') {
      const eye = { x: s.x + f.x * 0.55, y: s.y + 0.45, z: s.z + f.z * 0.55 };
      const d = dir(s.yaw + game.lookOffset.yaw, game.lookOffset.pitch);
      return { pos: eye, look: { x: eye.x + d.x, y: eye.y + d.y, z: eye.z + d.z } };
    }
    const d = dir(c.yaw, c.pitch);
    const look = { x: s.x, y: s.y + 0.4, z: s.z };
    const want = { x: s.x - d.x * 7, y: s.y + 0.4 - d.y * 7 + 1.4, z: s.z - d.z * 7 };
    const k = Math.max(0.3, segmentClip(solids, look, want));
    return { pos: { x: look.x + (want.x - look.x) * k, y: look.y + (want.y - look.y) * k, z: look.z + (want.z - look.z) * k }, look };
  }
  if (game.pose?.kind === 'bowl') {
    // 高一点、偏一侧，角色不挡球瓶
    return { pos: { x: p.x + 0.7, y: p.y + 2.2, z: p.z + 0.9 }, look: { x: p.x - 4.5, y: p.y + 0.1, z: p.z } };
  }
  const posed = game.pose && ['sit', 'lie', 'bath'].includes(game.pose.kind);
  const headY = game.pose?.kind === 'lie' ? 0.75 : posed ? 1.18 : p.crouch ? 1.0 : p.mode === 'swim' ? 1.05 : 1.55;
  const head = { x: p.x, y: p.y + headY, z: p.z };
  const view = game.space === 'whale' ? 'first' : c.view;
  if (view === 'first' || game.panel?.type === 'bookRead') {
    const d = dir(c.yaw, c.pitch);
    return { pos: head, look: { x: head.x + d.x, y: head.y + d.y, z: head.z + d.z } };
  }
  if (game.panel?.type === 'makeup') {
    const f = dir(p.yaw, 0);
    const face = { x: p.x, y: p.y + 1.55, z: p.z };
    return { pos: { x: face.x + f.x * 0.75, y: face.y, z: face.z + f.z * 0.75 }, look: face };
  }
  const yaw = view === 'front' ? c.yaw + Math.PI : c.yaw;
  const pitch = view === 'front' ? -c.pitch : c.pitch;
  const d = dir(yaw, pitch);
  const len = game.panel?.type === 'wardrobe' ? 2.4 : view === 'front' ? 2.6 : p.mode === 'fly' ? 6 : 4;
  const want = { x: head.x - d.x * len, y: head.y - d.y * len + 0.25, z: head.z - d.z * len };
  const k = Math.max(0.12, segmentClip(solids, head, want) * 0.96);
  return {
    pos: { x: head.x + (want.x - head.x) * k, y: head.y + (want.y - head.y) * k, z: head.z + (want.z - head.z) * k },
    look: head,
  };
}
