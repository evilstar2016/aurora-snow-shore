import { MAX } from '../core/survival.js';
import { QUESTS, SHARDS, currentQuest } from '../core/adventure.js';
import { VIEW_NAMES } from '../core/camera.js';

export function createHud(game) {
  const $ = (id) => document.getElementById(id);
  const cells = (id) => Array.from({ length: MAX }, () => $(id).appendChild(document.createElement('i')));
  const lives = cells('lives'), hunger = cells('hunger');
  const shardCells = SHARDS.map((s) => Object.assign($('shardbar').appendChild(document.createElement('i')), { title: s.hint }));
  let toastTimer = null, questTimer = null;
  const MODE = { walk: '步行', swim: '游泳', fly: '飞行', sub: '潜艇' };

  return {
    toast(text) {
      $('toast').textContent = text;
      $('toast').classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3200);
    },
    questDone(text) {
      $('questdone').textContent = `✓ ${text}`;
      $('questdone').classList.add('show');
      clearTimeout(questTimer);
      questTimer = setTimeout(() => $('questdone').classList.remove('show'), 3600);
    },
    droplets() {
      for (let i = 0; i < 60; i++) {
        const d = document.createElement('i');
        const s = 6 + Math.random() ** 2 * 46;
        Object.assign(d.style, { left: `${Math.random() * 100}%`, top: `${Math.random() * 95}%`, width: `${s}px`, height: `${s * 1.15}px`, animationDelay: `${Math.random() * 0.4}s` });
        d.addEventListener('animationend', () => d.remove());
        $('droplets').appendChild(d);
      }
    },
    clearDroplets() { $('droplets').replaceChildren(); },
    update() {
      const s = game.survival;
      lives.forEach((c, i) => c.classList.toggle('f', i < s.lives));
      hunger.forEach((c, i) => c.classList.toggle('f', i < s.hunger));
      const mode = game.space === 'whale' ? '鲸鱼腹中' : game.space === 'fantasy' ? '幻想空间' : MODE[game.player.mode];
      $('info').textContent = `${mode} · 视角：${game.pose?.kind === 'drive' ? (game.sub.view === 'ext' ? '潜艇外部' : '驾驶座') : VIEW_NAMES[game.cam.view]} · 鱼 ${game.inventory.fish}`;
      const q = currentQuest(game), box = $('quest');
      box.firstElementChild.textContent = q ? `任务 ${game.quests.size + 1}/${QUESTS.length}` : '任务全部完成';
      box.children[1].textContent = q ? `${q.text}${q.goal ? `（${Math.min(q.goal, q.count(game))}/${q.goal}）` : ''}` : '极光、大海和木屋，都是你的了';
      SHARDS.forEach((s, i) => shardCells[i].classList.toggle('f', game.shards.has(s.id)));
      $('freeze').style.display = s.freeze > 0 ? 'flex' : 'none';
      if (s.freeze > 0) $('countdown').textContent = Math.ceil(s.freeze);

      const prompt = $('prompt');
      let html = '';
      if (game.prompt && !game.panel) {
        const { label, exitOnly } = game.prompt;
        html = exitOnly ? label : `<b>T</b>${label}${game.pose && game.pose.kind !== 'drive' && !label.includes('X') ? '　<b>X</b>退出' : ''}`;
      }
      if (game.pose?.kind === 'drive') html = game.subDocked() ? '<b>T</b>离开潜艇　<b>L</b>探照灯　<b>V</b>视角' : '<b>Q/E</b>下潜上浮　<b>L</b>探照灯　<b>V</b>视角';
      if (prompt.dataset.html !== html) { prompt.innerHTML = html; prompt.dataset.html = html; }
      prompt.style.display = html ? 'block' : 'none';
      document.body.classList.toggle('driving', game.pose?.kind === 'drive');
      $('tvbar').style.display = game.nearbyTv() && !game.panel ? 'flex' : 'none';
    },
  };
}
