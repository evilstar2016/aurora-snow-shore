// 娱乐室的两个纯逻辑小游戏：21 点与滚球。
export function createCards(r = Math.random) {
  const deck = [];
  for (let v = 1; v <= 13; v++) for (const s of '♠♥♣♦') deck.push({ v, s });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const g = { deck, you: [], dealer: [], over: false, result: '' };
  g.you.push(deck.pop(), deck.pop());
  g.dealer.push(deck.pop());
  return g;
}
export function handValue(hand) {
  let sum = 0, aces = 0;
  for (const c of hand) { sum += Math.min(c.v, 10); if (c.v === 1) aces++; }
  return aces && sum + 10 <= 21 ? sum + 10 : sum;
}
export function hit(g) {
  if (g.over) return;
  g.you.push(g.deck.pop());
  if (handValue(g.you) > 21) { g.over = true; g.result = '爆牌了，庄家胜'; }
}
export function stand(g) {
  if (g.over) return;
  while (handValue(g.dealer) < 17) g.dealer.push(g.deck.pop());
  const a = handValue(g.you), b = handValue(g.dealer);
  g.over = true;
  g.result = b > 21 || a > b ? '你赢了！' : a === b ? '平局' : '庄家胜';
}

export const LANE = { startX: -11.4, endX: -17.3, z: -17.4, half: 0.62 };

export function createBowling() {
  const pins = [];
  for (let row = 0; row < 4; row++)
    for (let i = 0; i <= row; i++)
      pins.push({ x: -16.2 - row * 0.26, z: LANE.z + (i - row / 2) * 0.27, down: false });
  return { pins, aim: 0, ball: null, score: 0, rolls: 0 };
}
export function rollBall(b) {
  if (b.ball) return false;
  if (b.pins.every((p) => p.down) || b.rolls >= 2) { b.pins.forEach((p) => (p.down = false)); b.rolls = 0; }
  b.ball = { x: LANE.startX, z: LANE.z + b.aim * 0.5, vz: b.aim * 0.03 };
  b.rolls++;
  return true;
}
function knock(b, pin, side) {
  if (pin.down) return;
  pin.down = true;
  // 连锁：向后方与偏转方向的相邻球瓶传递
  for (const q of b.pins)
    if (!q.down && q.x < pin.x && Math.abs(q.z - pin.z - side * 0.13) < 0.07 && pin.x - q.x < 0.3) knock(b, q, side);
}
export function stepBowling(b, dt) {
  if (!b.ball) return null;
  const ball = b.ball;
  ball.x -= 4.2 * dt;
  ball.z += ball.vz * dt * 4;
  for (const p of b.pins)
    if (!p.down && Math.hypot(p.x - ball.x, p.z - ball.z) < 0.22) {
      const side = p.z >= ball.z ? 1 : -1;
      knock(b, p, side);
      ball.vz -= side * 0.025;
    }
  if (ball.x < LANE.endX || Math.abs(ball.z - LANE.z) > LANE.half) {
    b.ball = null;
    b.score = b.pins.filter((p) => p.down).length;
    return b.score;
  }
  return null;
}
