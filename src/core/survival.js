export const MAX = 10;
export const HUNGER_SECONDS = 600;
export const FREEZE_SECONDS = 10;
export const SHARK_INVULN = 3;

export const createSurvival = () => ({ lives: MAX, hunger: 0, outdoor: 0, freeze: 0, invuln: 0 });

/**
 * 推进生存状态。exposed 表示正在户外雪地/游泳/飞行（累计饥饿）。
 * 返回本帧事件：'starve'（开始暂停）、'revive'（暂停结束并扣血）。
 */
export function stepSurvival(s, dt, exposed) {
  const events = [];
  s.invuln = Math.max(0, s.invuln - dt);
  if (s.freeze > 0) {
    s.freeze -= dt;
    if (s.freeze <= 1e-9) {
      s.freeze = 0;
      s.lives = Math.max(0, s.lives - 1);
      s.hunger = 0;
      s.outdoor = 0;
      events.push('revive');
    }
    return events;
  }
  if (!exposed) return events;
  s.outdoor += dt;
  while (s.outdoor >= HUNGER_SECONDS - 1e-9 && s.hunger < MAX) {
    s.outdoor = Math.max(0, s.outdoor - HUNGER_SECONDS);
    s.hunger += 1;
  }
  if (s.hunger >= MAX) {
    s.freeze = FREEZE_SECONDS;
    events.push('starve');
  }
  return events;
}

export function eatMeal(s) { s.hunger = Math.max(0, s.hunger - 1); }

/** 鲨鱼咬中：无敌时间内不重复扣血。 */
export function sharkHit(s) {
  if (s.invuln > 0 || s.freeze > 0) return false;
  s.lives = Math.max(0, s.lives - 1);
  s.invuln = SHARK_INVULN;
  return true;
}
