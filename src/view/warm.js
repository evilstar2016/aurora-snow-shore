// 预热：进入之前把所有场景会用到的着色器并行编译好，把贴图分批传进显存。
// three.js 默认在第一次画到某个材质时才编译，并且卡住页面等结果；集显上一批程序要好几秒。
import * as THREE from 'three';

/** 让出主线程，浏览器可以先处理输入和重绘。 */
export const breathe = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => { setTimeout(r); }));

/** 等这一帧画完再继续，不和绘制挤在同一个任务里。 */
const afterFrame = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r)); });

/** compile() 只看 traverse，这样不必把物体移出原来的场景，也不会把场景里的灯重复计数。 */
class Batch extends THREE.Object3D {
  constructor(list) { super(); this.list = list; }
  traverse(f) { this.list.forEach(f); }
}

const shape = (o) => [o.type, !!o.isSkinnedMesh, !!o.isInstancedMesh, !!o.instanceColor, Object.keys(o.geometry.attributes)].join();
/** 每种“材质 × 几何形式”取一个代表。 */
function representatives(roots) {
  const found = new Map();
  for (const root of roots) root.traverse((o) => { if (o.material) found.set(`${o.material.uuid}|${shape(o)}`, o); });
  return [...found.values()];
}

export function createWarmer(renderer) {
  const CHUNK = 12, used = new WeakSet();
  let pause = breathe;
  const compile = (list, camera, scene, target) => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target); // 输出到画布还是缓冲，编译出的程序不同
    renderer.compile(new Batch(list), camera, scene);
    renderer.setRenderTarget(before);
  };
  return {
    /** 玩家进入后调用：之后每帧只预热一小步，并省掉会让主线程排队等显卡的查错。 */
    goLive() { pause = afterFrame; renderer.debug.checkShaderErrors = false; },
    pause: () => pause(),
    /** 提交编译，不等结果。scene 提供灯光与雾；target 必须与正式绘制时一致。 */
    async programs(roots, camera, scene, target = null) {
      const list = representatives(roots);
      for (let i = 0; i < list.length; i += CHUNK) {
        compile(list.slice(i, i + CHUNK), camera, scene, target);
        await pause();
      }
    },
    /** 投影用的深度着色器由 three.js 内部创建，这里按同样的参数编译一份，正式绘制时会复用。 */
    shadows(roots, camera, scene, target) {
      const FLIP = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
      const seen = new Map();
      for (const root of roots) root.traverse((o) => {
        if (!o.isMesh || !o.castShadow) return;
        const { map, side, shadowSide } = o.material, s = shadowSide ?? FLIP[side];
        const key = `${shape(o)}|${s}|${!!map}`;
        if (!seen.has(key)) seen.set(key, [o, new THREE.MeshDepthMaterial({ side: s, map })]);
      });
      const { fog } = scene;
      scene.fog = null; // 画投影时没有雾
      for (const [o, depth] of seen.values()) {
        const { material } = o;
        o.material = depth;
        compile([o], camera, scene, target);
        o.material = material;
      }
      scene.fog = fog;
    },
    /** 等所有已提交的程序编译完，并逐个取用一次：首次取用要同步等显卡进程，不能攒到同一帧里。 */
    async ready(limit = 20000) {
      const end = performance.now() + limit;
      let waiting = renderer.info.programs.filter((p) => !used.has(p));
      while (waiting.length) {
        const late = performance.now() > end; // 迟迟编译不完就直接用：画面仍然正确，只是会卡一下
        for (const p of waiting.filter((x) => late || x.isReady())) { p.getUniforms(); used.add(p); await pause(); }
        waiting = waiting.filter((p) => !used.has(p));
        if (waiting.length) await new Promise((r) => { setTimeout(r, 8); });
      }
    },
    async textures(roots) {
      const list = new Set();
      for (const root of roots) root.traverse((o) => { if (o.material) for (const v of Object.values(o.material)) if (v?.isTexture && v.image) list.add(v); });
      let start = performance.now();
      for (const t of list) {
        renderer.initTexture(t);
        if (performance.now() - start > 6) { await pause(); start = performance.now(); }
      }
    },
    /** 等显卡画完已提交的内容。 */
    async drawn() {
      const gl = renderer.getContext(), fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!fence) return;
      gl.flush();
      for (const end = performance.now() + 5000; performance.now() < end;) {
        const s = gl.clientWaitSync(fence, 0, 0);
        if (s !== gl.TIMEOUT_EXPIRED) break;
        await new Promise((r) => { setTimeout(r, 4); });
      }
      gl.deleteSync(fence);
    },
  };
}
