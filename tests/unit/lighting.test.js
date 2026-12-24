import test from 'node:test';
import assert from 'node:assert/strict';
import chunk from 'three/src/renderers/shaders/ShaderChunk/lights_fragment_begin.glsl.js';
import { skipUnlit } from '../../src/view/lighting.js';

test('点光与聚光的着色片段都加上了“照不到就跳过”，平行光不受影响', () => {
  const { code, count } = skipUnlit(chunk);
  assert.equal(count, 2, 'three.js 的光照片段换了写法，需要更新 src/view/lighting.js');
  assert.equal(code.split('if ( directLight.visible ) RE_Direct(').length - 1, 2);
  assert.equal(code.replaceAll('if ( directLight.visible ) RE_Direct(', 'RE_Direct('), chunk);
});
