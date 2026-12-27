// 把不会动的零件合并成少数几个网格：外观不变，绘制次数从几百降到几十。
import * as THREE from 'three';

/**
 * 没有贴图的零件共用这一种材质，颜色、粗糙度、金属度、自发光都写在顶点上，
 * 所以不同颜色的木头、布料、金属可以合成一次绘制。
 */
const plain = (side) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side });
  m.name = 'plain';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 surface; attribute vec3 glow; varying vec2 vSurface; varying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface; vGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSurface; varying vec3 vGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
  };
  m.customProgramCacheKey = () => 'plain';
  return m;
};
const PLAIN = { [THREE.FrontSide]: plain(THREE.FrontSide), [THREE.DoubleSide]: plain(THREE.DoubleSide) };

const isPlain = (m) => m.isMeshStandardMaterial && !m.map && !m.normalMap && !m.transparent && !m.vertexColors && !Object.hasOwn(m, 'onBeforeCompile') && !!PLAIN[m.side];

/** 够大的零件参与投影，小摆件只接收，省开销。要在合并之前标记。 */
export function markShadows(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.transparent || !o.material.isMeshStandardMaterial) return;
    o.geometry.computeBoundingSphere();
    const size = o.geometry.boundingSphere.radius * Math.max(...o.scale.toArray());
    if (size > 0.45 && size < 30) o.castShadow = true;
    if (size < 30) o.receiveShadow = true;
  });
}

const p = new THREE.Vector3(), normalMatrix = new THREE.Matrix3(), toRoot = new THREE.Matrix4(), local = new THREE.Matrix4();

function build(list, inverse, kind) {
  let vertices = 0, indices = 0;
  const parts = list.map((o) => {
    // 平面着色的零件拆开顶点，法线直接取面的朝向
    const flat = kind === 'plain' && o.material.flatShading, g = !flat ? o.geometry : o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    if (flat) g.computeVertexNormals();
    vertices += g.attributes.position.count;
    indices += g.index ? g.index.count : g.attributes.position.count;
    return [o, g];
  });
  const position = new Float32Array(vertices * 3), normal = kind === 'line' ? null : new Float32Array(vertices * 3), uv = kind === 'mapped' ? new Float32Array(vertices * 2) : null;
  const color = kind === 'plain' ? new Float32Array(vertices * 3) : null, surface = color && new Float32Array(vertices * 2), glow = color && new Float32Array(vertices * 3);
  const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
  let v = 0, n = 0;
  for (const [o, g] of parts) {
    local.multiplyMatrices(inverse, o.matrixWorld);
    normalMatrix.getNormalMatrix(local);
    const { position: a, normal: b, uv: c } = g.attributes, m = o.material;
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i).applyMatrix4(local).toArray(position, (v + i) * 3);
      if (normal) p.fromBufferAttribute(b, i).applyMatrix3(normalMatrix).normalize().toArray(normal, (v + i) * 3);
      if (uv) { uv[(v + i) * 2] = c.getX(i); uv[(v + i) * 2 + 1] = c.getY(i); }
      if (color) {
        m.color.toArray(color, (v + i) * 3);
        surface[(v + i) * 2] = m.roughness; surface[(v + i) * 2 + 1] = m.metalness;
        glow[(v + i) * 3] = m.emissive.r * m.emissiveIntensity; glow[(v + i) * 3 + 1] = m.emissive.g * m.emissiveIntensity; glow[(v + i) * 3 + 2] = m.emissive.b * m.emissiveIntensity;
      }
    }
    const count = g.index ? g.index.count : a.count;
    for (let i = 0; i < count; i++) index[n + i] = v + (g.index ? g.index.getX(i) : i);
    v += a.count; n += count;
  }
  const out = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index, 1));
  for (const [name, array, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3], ['surface', surface, 2], ['glow', glow, 3]])
    if (array) out.setAttribute(name, new THREE.BufferAttribute(array, size));
  return out;
}

/**
 * 合并 root 之下所有网格和线段，放回 root。cell(世界坐标) 返回分区名：同一分区的才合并，
 * 这样视野外的分区整块不画，近处的分区先画、挡住远处的。之后再动其中的零件不会生效。
 */
export function merge(root, cell = () => '') {
  root.updateMatrixWorld(true);
  toRoot.copy(root.matrixWorld).invert();
  const sets = new Map(), center = new THREE.Vector3();
  root.traverse((o) => {
    const line = o.isLineSegments;
    if (o === root || (!line && (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh)) || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    const kind = line ? 'line' : isPlain(o.material) ? 'plain' : 'mapped';
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    o.geometry.boundingBox.getCenter(center).applyMatrix4(o.matrixWorld);
    const key = [kind, kind === 'plain' ? o.material.side : o.material.id, o.renderOrder, o.castShadow, o.receiveShadow, cell(center)].join('|');
    if (!sets.has(key)) sets.set(key, { kind, list: [] });
    sets.get(key).list.push(o);
  });
  for (const { kind, list } of sets.values()) {
    const [first] = list, geometry = build(list, toRoot, kind);
    for (const o of list) o.removeFromParent();
    const m = kind === 'line' ? new THREE.LineSegments(geometry, first.material) : new THREE.Mesh(geometry, kind === 'plain' ? PLAIN[first.material.side] : first.material);
    m.renderOrder = first.renderOrder;
    m.castShadow = first.castShadow;
    m.receiveShadow = first.receiveShadow;
    root.add(m);
  }
  // 清掉只剩空壳的分组
  const empty = [];
  root.traverse((o) => { if (o !== root && o.type === 'Group') { let used = false; o.traverse((c) => { used ||= c.type !== 'Group'; }); if (!used) empty.push(o); } });
  for (const o of empty) o.removeFromParent();
  return root;
}
