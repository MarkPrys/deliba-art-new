import * as THREE from 'three';
import {addCoastTerrain, seaLevel, shoreline} from './coast-terrain.js';
import {createGullFlight} from './coast-gulls.js';

const dayLight = new THREE.Vector3(.035, .074, -1).normalize();
const moonLight = new THREE.Vector3(-.059, .077, -1).normalize();
const coastInclination = .03;

const atmosphere = `
  uniform float night;
  uniform vec3 dayLight;
  uniform vec3 moonLight;

  vec3 horizonColor() {
    return mix(vec3(.675, .753, .762), vec3(.033, .069, .121), night);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7))) +
      vec4(0.0, 127.1, 311.7, 438.8)) * 43758.5453);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
  }
`;

const skyFragment = `
  ${atmosphere}
  uniform float time;
  varying vec3 vDirection;

  void main() {
    vec3 ray = normalize(vDirection);
    float altitude = max(ray.y - ${coastInclination}, 0.0);
    vec3 zenith = mix(vec3(.175, .388, .619), vec3(.006, .016, .051), night);
    vec3 sky = mix(horizonColor(), zenith, 1.0 - exp(-altitude * 10.5));

    float sunDistance = distance(ray, dayLight);
    float moonDistance = distance(ray, moonLight);
    sky += (1.0 - night) * vec3(.28, .19, .10) * exp(-sunDistance * 8.0);
    sky += night * vec3(.09, .14, .24) * exp(-moonDistance * 22.0);

    vec2 clouds = vec2(ray.x * 27.0 - time * .012, ray.y * 109.0);
    float wisps = noise(clouds) * .63 + noise(clouds * 2.17) * .25 + noise(clouds * 4.1) * .12;
    float cover = smoothstep(.48, .79, wisps) * smoothstep(.036, .069, ray.y);
    vec3 cloudColor = mix(vec3(.91, .886, .822), vec3(.125, .169, .225), night);
    sky = mix(sky, cloudColor, cover * mix(.61, .36, night));

    float moon = (1.0 - smoothstep(.0039, .0056, moonDistance)) * night;
    sky = mix(sky, vec3(.86, .91, .97), moon * (1.0 - cover * .6));
    gl_FragColor = vec4(sky, 1.0);
  }
`;

const waves = `
  uniform float time;

  vec3 wave(vec2 p, vec2 direction, float frequency, float amplitude, float speed) {
    float phase = dot(p, direction) * frequency - time * speed;
    return vec3(amplitude * sin(phase), amplitude * frequency * cos(phase) * direction);
  }

  vec3 swells(vec2 p) {
    return wave(p, vec2(.23, .973), 2.2, .049, 1.28)
      + wave(p, vec2(-.51, .86), 3.6, .024, 1.7)
      + wave(p, vec2(.75, .66), 6.3, .011, 2.4);
  }
`;

const waterFragment = `
  ${atmosphere}
  ${waves}
  ${shoreline}
  varying vec3 vWorld;
  varying vec2 vWater;

  void main() {
    vec3 eye = normalize(cameraPosition - vWorld);
    float distanceToEye = distance(cameraPosition, vWorld);
    vec3 swell = swells(vWater) + wave(vWater, vec2(-.32, .947), 14.0, .004, 3.1);
    vec3 normal = normalize(vec3(-swell.y, 1.0, ${coastInclination} - swell.z));
    vec3 reflection = reflect(-eye, normal);
    float horizon = pow(1.0 - max(dot(normal, eye), 0.0), 4.0);
    float shimmer = noise(vWater * vec2(.55, 1.5) + vec2(time * .042, 0.0));
    vec3 deep = mix(vec3(.046, .194, .238), vec3(.007, .024, .047), night);
    vec3 shallow = mix(vec3(.121, .343, .357), vec3(.015, .061, .093), night);
    vec3 color = mix(deep, shallow, shimmer) + horizon * horizonColor() * .25;
    float waterline = shoreX(vWater.y) - vWater.x;
    float coastFade = smoothstep(-135.0, -74.0, vWater.y);
    float nearShore = (1.0 - smoothstep(.06, 1.45, abs(waterline))) * coastFade;
    vec3 lagoon = mix(vec3(.197, .465, .413), vec3(.027, .087, .105), night);
    color = mix(color, lagoon, nearShore * .7);

    float sunPath = exp(-distance(reflection, dayLight) * 9.0);
    float moonPath = exp(-distance(reflection, moonLight) * 13.0);
    float glints = smoothstep(.36, .78, shimmer);
    color += (1.0 - night) * vec3(.45, .37, .23) * sunPath * (.36 + glints);
    color += night * vec3(.26, .43, .61) * moonPath * (.3 + glints * 1.6);
    float wash = .22 + .16 * sin(vWater.y * 1.18 - time * 1.9);
    float crest = 1.0 - smoothstep(.02, .18, abs(waterline - wash));
    float foam = crest * smoothstep(.24, .72, shimmer) * coastFade;
    color = mix(color, mix(vec3(.84, .88, .79), vec3(.16, .22, .29), night), foam * .69);
    color = mix(color, horizonColor(), smoothstep(33.0, 191.0, distanceToEye) * .9);
    gl_FragColor = vec4(color, 1.0);
  }
`;

function waveHeight(x, z, time) {
  return .049 * Math.sin((.23 * x + .973 * z) * 2.2 - time * 1.28)
    + .024 * Math.sin((-.51 * x + .86 * z) * 3.6 - time * 1.7)
    + .011 * Math.sin((.75 * x + .66 * z) * 6.3 - time * 2.4);
}

function addBuoys(coast) {
  const hullShape = new THREE.LatheGeometry([
    new THREE.Vector2(0, -.125), new THREE.Vector2(.11, -.115),
    new THREE.Vector2(.159, -.03), new THREE.Vector2(.146, .047),
    new THREE.Vector2(.103, .085), new THREE.Vector2(.052, .098),
  ], 18);
  const mast = new THREE.CylinderGeometry(.024, .047, .195, 10);
  mast.translate(0, .168, 0);
  const lamp = new THREE.SphereGeometry(.042, 12, 8);
  lamp.translate(0, .281, 0);
  const hull = new THREE.MeshStandardMaterial({color: 0xab5638, roughness: .74});
  const top = new THREE.MeshStandardMaterial({color: 0x6d4236, roughness: .8});
  const beacon = new THREE.MeshBasicMaterial({color: 0xffdcac, toneMapped: false});
  const buoys = [
    [-8.9, -43.5, 1.4],
    [-4.8, -53, 1.32],
    [-2.9, -68, 1.38],
    [-13.4, -99, 1.5],
  ].map(([x, z, scale]) => {
    const buoy = new THREE.Group();
    buoy.position.set(x, 0, z);
    buoy.scale.setScalar(scale);
    buoy.add(new THREE.Mesh(hullShape, hull), new THREE.Mesh(mast, top), new THREE.Mesh(lamp, beacon));
    coast.add(buoy);
    return buoy;
  });
  return {buoys, beacon};
}

export function createCoastWorld() {
  const scene = new THREE.Scene();
  const coast = new THREE.Group();
  coast.rotation.x = coastInclination;
  scene.add(coast);
  const uniforms = {
    night: {value: 0}, time: {value: 0},
    dayLight: {value: dayLight}, moonLight: {value: moonLight},
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(215, 24, 12), new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: skyFragment,
  }));
  scene.add(sky);

  const surface = new THREE.PlaneGeometry(150, 200, 112, 136);
  surface.rotateX(-Math.PI / 2);
  surface.translate(0, 0, -93.5);
  const ocean = new THREE.Mesh(surface, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      ${waves}
      ${shoreline}
      varying vec3 vWorld;
      varying vec2 vWater;
      void main() {
        vWater = position.xz;
        vec3 p = position;
        float waterline = shoreX(vWater.y) - vWater.x;
        p.y += swells(vWater).x * mix(.36, 1.0, smoothstep(.04, .8, waterline));
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: waterFragment,
  }));
  ocean.position.y = seaLevel;
  coast.add(ocean);

  const ambient = new THREE.HemisphereLight(0xf4f8ff, 0x7695a7, 1);
  const key = new THREE.DirectionalLight(0xfff0d7, 1);
  key.position.set(2, 7, -4);
  scene.add(ambient, key);
  const dayAmbient = new THREE.Color(0xf4f8ff);
  const nightAmbient = new THREE.Color(0x779bce);
  const dayKey = new THREE.Color(0xfff0d7);
  const nightKey = new THREE.Color(0xbcd6ff);
  const dayBeacon = new THREE.Color(0xb39069);
  const nightBeacon = new THREE.Color(0xffb766);
  const {buoys, beacon} = addBuoys(coast);
  const animateGulls = createGullFlight(coast);
  addCoastTerrain(coast, uniforms, atmosphere);

  function update(time, night, eye) {
    uniforms.time.value = time;
    uniforms.night.value = night;
    sky.position.copy(eye);
    ambient.color.copy(dayAmbient).lerp(nightAmbient, night);
    ambient.intensity = THREE.MathUtils.lerp(1.35, .45, night);
    key.color.copy(dayKey).lerp(nightKey, night);
    key.intensity = THREE.MathUtils.lerp(1.8, .65, night);
    beacon.color.copy(dayBeacon).lerp(nightBeacon, night).multiplyScalar(1 + night * 1.15);
    for (const buoy of buoys) {
      const {x, z} = buoy.position;
      buoy.position.y = ocean.position.y + waveHeight(x, z, time);
      buoy.rotation.set(.075 * Math.sin(time * 1.28 + z), 0, .1 * Math.sin(time * .88 + x));
    }
    animateGulls(time);
  }

  return {scene, update};
}
