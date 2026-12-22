import * as THREE from 'three';
import {createCoastWorld} from './coast-world.js';

const revealDuration = 2200;

export function createWindowView(dark) {
  // The hidden seascape now fills the centre bay behind the terrace railing.
  const width = 2.7;
  const height = 3.18;
  const targetWidth = 640;
  const targetHeight = Math.round(targetWidth * height / width);
  const near = .35;
  const far = 240;
  const target = new THREE.WebGLRenderTarget(targetWidth, targetHeight, {
    depthTexture: new THREE.DepthTexture(targetWidth, targetHeight),
    stencilBuffer: false,
  });
  const coastOpacity = {value: 1};
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.ShaderMaterial({
    uniforms: {
      coast: {value: target.texture},
      depth: {value: target.depthTexture},
      texel: {value: new THREE.Vector2(1 / targetWidth, 1 / targetHeight)},
      clipPlanes: {value: new THREE.Vector2(near, far)},
      coastOpacity,
    },
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vGlass;
      void main() {
        vGlass = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D coast;
      uniform sampler2D depth;
      uniform vec2 texel;
      uniform vec2 clipPlanes;
      uniform float coastOpacity;
      varying vec2 vGlass;

      void main() {
        if (coastOpacity < .001) discard;
        float z = texture2D(depth, vGlass).x;
        float distanceToEye = clipPlanes.x * clipPlanes.y / mix(clipPlanes.y, clipPlanes.x, z);
        vec2 radius = texel * mix(3.6, 7.7, smoothstep(8.0, 48.0, distanceToEye));
        vec3 color = texture2D(coast, vGlass).rgb * .12;
        for (int i = 0; i < 8; i++) {
          float angle = float(i) * .785398;
          color += texture2D(coast, vGlass + vec2(cos(angle), sin(angle)) * radius * .46).rgb * .068;
          angle += .392699;
          color += texture2D(coast, vGlass + vec2(cos(angle), sin(angle)) * radius).rgb * .042;
        }
        gl_FragColor = vec4(color, coastOpacity);
        #include <colorspace_fragment>
      }
    `,
  }));
  glass.name = 'WindowSeascape';
  glass.visible = false;
  glass.position.set(0, height / 2, -4.96);
  const camera = new THREE.PerspectiveCamera(40, width / height, near, far);
  const coast = createCoastWorld();
  const eye = new THREE.Vector3();
  const lastEye = new THREE.Vector3();
  const projection = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  let lastFrame = -Infinity;
  let lastNight = -1;
  let motionTime = 0;
  let night = dark ? 1 : 0;
  let reveal = null;

  function show(animate, onRevealed) {
    glass.visible = true;
    coastOpacity.value = animate ? 0 : 1;
    reveal = animate ? {elapsed: 0, lastTime: null, onRevealed} : null;
    if (!animate) onRevealed?.();
  }

  function hide() {
    glass.visible = false;
    reveal = null;
  }

  function render(renderer, roomCamera, time, reducedMotion, cameraReady = true) {
    if (!glass.visible) return;
    if (reveal) {
      if (reveal.lastTime === null && !cameraReady) return;
      if (reveal.lastTime !== null) reveal.elapsed += Math.min(time - reveal.lastTime, 100);
      reveal.lastTime = time;
      const {elapsed} = reveal;
      coastOpacity.value = THREE.MathUtils.smoothstep(elapsed, 0, revealDuration);
      if (elapsed >= revealDuration) {
        const {onRevealed} = reveal;
        reveal = null;
        onRevealed?.();
      }
    }
    if (coastOpacity.value === 0) return;
    glass.updateWorldMatrix(true, false);
    projection.multiplyMatrices(roomCamera.projectionMatrix, roomCamera.matrixWorldInverse);
    if (!frustum.setFromProjectionMatrix(projection).intersectsObject(glass)) return;

    glass.worldToLocal(roomCamera.getWorldPosition(eye));
    if (eye.z <= .08) return;
    const moved = eye.distanceToSquared(lastEye);
    if (time - lastFrame < 1000 / 30 && moved < .0064) return;
    if (reducedMotion && moved < .000001 && Math.abs(night - lastNight) < .001) return;

    // Match the perspective seen through the window from the current room camera.
    const scale = near / eye.z;
    camera.position.copy(eye);
    camera.projectionMatrix.makePerspective(
      (-width / 2 - eye.x) * scale, (width / 2 - eye.x) * scale,
      (height / 2 - eye.y) * scale, (-height / 2 - eye.y) * scale, near, far,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    if (!reducedMotion) motionTime = time / 1000;
    coast.update(motionTime, night, eye);

    const previousTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      renderer.render(coast.scene, camera);
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
    lastFrame = time;
    lastEye.copy(eye);
    lastNight = night;
  }

  return {
    mesh: glass,
    show,
    hide,
    render,
    nightAmount: () => night,
    setNightAmount: amount => { night = amount; },
  };
}
