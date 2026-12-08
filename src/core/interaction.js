// T 键只在这里仲裁：每帧选出唯一目标，按下时只触发它。
export function pickInteraction(list, game) {
  const p = game.player;
  let best = null, bestScore = Infinity;
  for (const it of list) {
    const pos = typeof it.pos === 'function' ? it.pos(game) : it.pos;
    const dx = pos.x - p.x, dz = pos.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > it.r || Math.abs((pos.y ?? p.y) - p.y) > (it.dy ?? 2.4)) continue;
    const label = it.label(game);
    if (!label) continue;
    // 距离优先，面朝目标略加分，priority 越高越优先。
    const facing = d > 0.2 ? (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / d : 1;
    const score = d / it.r - 0.25 * facing - (it.priority ?? 0);
    if (score < bestScore) { bestScore = score; best = { it, label, pos }; }
  }
  return best;
}
