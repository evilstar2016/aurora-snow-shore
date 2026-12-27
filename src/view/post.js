// 世界场景的后处理：场景画进多重采样缓冲（只解析一次）→ 泛光 → 与色调映射合并成一次全屏输出。
// 各画质档走同一条路，只是关掉泛光，因此降画质时不会重新编译材质。
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const { BlurDirectionX, BlurDirectionY } = UnrealBloomPass;

export function createPost(renderer) {
  // 泛光与输出都不读深度，不必解析它
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, resolveDepthBuffer: false });
  // 泛光：只有灯、火、极光、冰晶这类真正亮的东西会发光
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.38, 0.6, 0.82);
  bloom.highPassUniforms.tDiffuse.value = target.texture;
  Object.assign(bloom.compositeMaterial.uniforms, { bloomStrength: { value: bloom.strength }, bloomRadius: { value: bloom.radius } });
  const glow = bloom.renderTargetsHorizontal[0];
  const output = new THREE.RawShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { scene: { value: target.texture }, glow: { value: glow.texture }, amount: { value: 1 }, toneMappingExposure: { value: 1 } },
    vertexShader: 'precision highp float; attribute vec3 position; attribute vec2 uv; varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float;
      uniform sampler2D scene, glow; uniform float amount; varying vec2 u;
      #include <tonemapping_pars_fragment>
      #include <colorspace_pars_fragment>
      void main(){ vec3 c = texture2D(scene, u).rgb + texture2D(glow, u).rgb * amount;
        gl_FragColor = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0)); }`,
  });
  const quad = new FullScreenQuad();
  const draw = (material, to) => {
    quad.material = material;
    renderer.setRenderTarget(to);
    quad.render(renderer);
  };

  return {
    target,
    /** 每个全屏着色器的替身网格与输出目标，供预热编译。几何属性要与 FullScreenQuad 一致（没有法线）。 */
    proxies: [
      ...[bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial].map((m) => [m, glow]),
      [output, null],
    ].map(([m, to]) => [new THREE.Mesh(new THREE.PlaneGeometry(2, 2).deleteAttribute('normal'), m), to]),
    setSize(w, h) {
      target.setSize(w, h);
      bloom.setSize(w, h);
    },
    render(scene, camera, glowing) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const { autoClear } = renderer;
      renderer.autoClear = false;
      if (glowing) {
        draw(bloom.materialHighPassFilter, bloom.renderTargetBright);
        let input = bloom.renderTargetBright;
        bloom.separableBlurMaterials.forEach((m, i) => {
          for (const [direction, to] of [[BlurDirectionX, bloom.renderTargetsHorizontal[i]], [BlurDirectionY, bloom.renderTargetsVertical[i]]]) {
            m.uniforms.colorTexture.value = input.texture;
            m.uniforms.direction.value = direction;
            draw(m, to);
            input = to;
          }
        });
        draw(bloom.compositeMaterial, glow);
      }
      output.uniforms.amount.value = glowing ? 1 : 0;
      output.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
      draw(output, null);
      renderer.autoClear = autoClear;
    },
  };
}
