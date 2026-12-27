// 点光和聚光照不到的像素跳过光照计算。three.js 原本对每盏灯都算完整的高光与漫反射，再乘以 0。
import { ShaderChunk } from 'three';

const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** 返回改写后的片段与改动处数；处数不是 2 说明 three.js 换了写法，单元测试会报错。 */
export function skipUnlit(chunk) {
  let count = 0;
  const code = chunk.replace(/get(?:Point|Spot)LightInfo\([\s\S]*?RE_Direct\([^;]*;/g, (block) => {
    if (!block.endsWith(CALL)) return block;
    count++;
    return `${block.slice(0, -CALL.length)}if ( directLight.visible ) ${CALL}`;
  });
  return { code, count };
}

ShaderChunk.lights_fragment_begin = skipUnlit(ShaderChunk.lights_fragment_begin).code;
