import { navPoints, navInfo, toMap, MAP_VIEW, compassName, edgeArrow } from '../core/navigation.js';
import { coastZ } from '../core/terrain.js';
import { HOUSE, SUITE } from '../core/layout.js';

export function createNav(view, game) {
  const canvas = document.getElementById('minimap');
  const x = canvas.getContext('2d');
  const compass = document.getElementById('compass');
  const arrow = document.getElementById('navArrow');
  const W = canvas.width, H = canvas.height;

  // 静态底图
  const base = document.createElement('canvas');
  base.width = W; base.height = H;
  const b = base.getContext('2d');
  b.fillStyle = '#0e3a5a'; b.fillRect(0, 0, W, H);
  b.fillStyle = '#c9d8ea';
  b.beginPath(); b.moveTo(0, 0);
  for (let wx = MAP_VIEW.x0; wx <= MAP_VIEW.x1; wx += 2) { const p = toMap(wx, coastZ(wx), W, H); b.lineTo(p.u, p.v); }
  b.lineTo(W, 0); b.fill();
  const rect = (r, color) => { const a = toMap(r.x0, r.z0, W, H), c = toMap(r.x1, r.z1, W, H); b.fillStyle = color; b.fillRect(a.u, a.v, c.u - a.u, c.v - a.v); };
  rect(HOUSE, '#8a5a3a');
  rect(SUITE, 'rgba(160,240,255,0.35)');
  b.fillStyle = '#334'; b.font = 'bold 12px sans-serif'; b.fillText('北 ↑', W - 34, 16);

  const inMap = (p) => ({ u: Math.max(6, Math.min(W - 6, p.u)), v: Math.max(6, Math.min(H - 6, p.v)) });

  return {
    update() {
      x.drawImage(base, 0, 0);
      const pts = navPoints(game);
      x.font = '10px sans-serif';
      const place = (game.space === 'world' ? game.player : game.saved?.pos) ?? game.fantasy?.from ?? game.ocean.whale;
      for (const [key, t] of Object.entries(pts)) {
        const p = inMap(toMap(t.x, t.z, W, H));
        x.fillStyle = t.color; x.strokeStyle = '#000';
        x.beginPath(); x.arc(p.u, p.v, key === game.navTarget ? 6 : 4, 0, 7); x.fill(); x.stroke();
        const label = t.name;
        x.fillStyle = '#fff'; x.lineWidth = 3;
        const lx = Math.min(p.u + 7, W - label.length * 10 - 2), ly = p.v + (key === 'sub' ? -6 : key === 'dock' ? 12 : 3);
        x.strokeText(label, lx, ly); x.fillText(label, lx, ly);
        x.lineWidth = 1;
      }
      const me = inMap(toMap(place.x, place.z, W, H));
      const yaw = game.space === 'world' ? game.player.yaw : 0;
      x.save();
      x.translate(me.u, me.v);
      x.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
      x.fillStyle = '#ff4d6a'; x.strokeStyle = '#fff'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(0, -8); x.lineTo(5.5, 6); x.lineTo(0, 3); x.lineTo(-5.5, 6); x.closePath(); x.fill(); x.stroke();
      x.restore();

      if (game.space !== 'world') {
        compass.textContent = game.space === 'whale' ? '鲸鱼腹中 · 游回嘴边' : '幻想空间…';
        arrow.style.display = 'none';
        return;
      }
      const n = navInfo(game, game.navTarget);
      const rel = ((-n.relative * 180) / Math.PI);
      compass.innerHTML = `<span style="display:inline-block;transform:rotate(${rel.toFixed(0)}deg)">⬆</span> ${n.target.name}：${compassName(n.bearing)} ${Math.round(n.bearing)}° · ${n.distance.toFixed(0)} m`;

      // 水中：指向返航泊位的屏幕箭头，出屏贴边
      const p = game.player;
      const inWater = (p.mode === 'swim' || p.mode === 'sub') && p.y < -0.4;
      arrow.style.display = inWater ? 'block' : 'none';
      if (!inWater) return;
      const dock = pts.dock, cam = view.camera;
      const v = cam.position.clone().set(dock.x, dock.y, dock.z).applyMatrix4(cam.matrixWorldInverse);
      const behind = v.z > 0;
      v.applyMatrix4(cam.projectionMatrix);
      const e = edgeArrow(v.x, v.y, behind, 0.84);
      arrow.style.left = `${((e.x + 1) / 2) * window.innerWidth}px`;
      arrow.style.top = `${((1 - e.y) / 2) * window.innerHeight}px`;
      arrow.firstElementChild.style.transform = `rotate(${e.off ? e.angle : Math.PI}rad)`;
      const d = Math.hypot(dock.x - p.x, dock.y - p.y, dock.z - p.z);
      arrow.lastElementChild.textContent = `返航泊位 ${d.toFixed(0)}m`;
      arrow.dataset.off = e.off;
    },
  };
}
