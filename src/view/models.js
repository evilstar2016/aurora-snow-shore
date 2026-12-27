// 读取 public/models 里的 glb。来源与许可见 public/models/CREDITS.md。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const loadModel = (file) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(__MODELS__[file]);

/** 展开量化坐标并应用节点变换，得到可直接使用的几何体。 */
export function bake(source) {
  source.updateWorldMatrix(true, false);
  const g = new THREE.BufferGeometry().setIndex(source.geometry.index), v = new THREE.Vector3();
  const normals = new THREE.Matrix3().getNormalMatrix(source.matrixWorld);
  for (const [name, a] of Object.entries(source.geometry.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) continue;
    const size = name === 'color' ? 3 : a.itemSize, out = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) {
      if (name === 'uv') { out[i * 2] = a.getX(i); out[i * 2 + 1] = a.getY(i); continue; }
      v.fromBufferAttribute(a, i);
      if (name === 'position') v.applyMatrix4(source.matrixWorld);
      if (name === 'normal') v.applyMatrix3(normals).normalize();
      v.toArray(out, i * 3);
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  return g;
}

/** 按名字取出一个 glb 里的物件：名字 → { geometry, material }，第一次用到时才展开。 */
export function catalog(gltf) {
  const meshes = new Map(), ready = new Map();
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.set(o.name, o); });
  return (name) => {
    if (!ready.has(name)) {
      const m = meshes.get(name);
      if (!m) throw new Error(`缺少模型：${name}`);
      for (const t of [m.material.map, m.material.normalMap]) if (t) t.anisotropy = 4;
      Object.assign(m.material, { metalnessMap: null, metalness: 0 }); // 场景没有环境反射，金属会发黑
      ready.set(name, { geometry: bake(m), material: m.material });
    }
    return ready.get(name);
  };
}
