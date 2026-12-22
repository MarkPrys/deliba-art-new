import * as THREE from 'three';
import {addDuneDetails, duneTrail} from './coast-dune-details.js';

export const seaLevel = -2.1;
const shoreBase = .59;

// The mesh and the moving surf use the same shoreline in coastal coordinates.
export const shoreline = `
  float shoreX(float z) {
    float distance = max(-z, 0.0);
    return ${shoreBase} + .033 * distance + .21 * sin(distance * .23) + .095 * sin(distance * .57)
      - 3.9 * smoothstep(23.0, 69.0, distance) - 4.0 * smoothstep(70.0, 105.0, distance)
      - 24.0 * (1.0 - smoothstep(24.0, 43.0, distance));
  }
`;

function shoreX(z) {
  const distance = Math.max(-z, 0);
  return shoreBase + .033 * distance + .21 * Math.sin(distance * .23) + .095 * Math.sin(distance * .57)
    - 3.9 * THREE.MathUtils.smoothstep(distance, 23, 69)
    - 4 * THREE.MathUtils.smoothstep(distance, 70, 105)
    - 24 * (1 - THREE.MathUtils.smoothstep(distance, 24, 43));
}

const peaks = [
  // The low headland meets the beach, with a higher ridge behind it.
  [2.1, -53, 2.1, 3.7, 19],
  [4.6, -61, 3.3, 5.2, 23],
  [8.2, -69, 4.4, 6.0, 23],
  [-2.9, -111, 5.0, 4.7, 22],
  [-.1, -104, 6.05, 5.8, 23],
  [5.4, -119, 7.2, 7.1, 26],
  [11.9, -128, 5.7, 8.0, 24],
];

function terrainHeight(x, z, inland) {
  const inside = Math.max(inland, 0);
  const dune = .155 * inland / (1 + .29 * inside)
    + .048 * Math.sin(z * .74 + x * 2.3) * THREE.MathUtils.smoothstep(inside, 0, 1.25);
  const bluffHeight = .08 + .19 * THREE.MathUtils.smoothstep(x, -1, 5);
  const bluff = bluffHeight * THREE.MathUtils.smoothstep(z, -42, -20)
    * THREE.MathUtils.smoothstep(inside, .4, 8);
  let ridge = 0;
  for (const [peakX, peakZ, height, width, length] of peaks) {
    const depth = (z - peakZ) / length;
    const slope = (x - peakX) / width + .24 * depth;
    const foot = Math.max(1 - Math.hypot(slope, depth), 0);
    ridge = Math.max(ridge, height * foot ** 1.21);
  }
  const folds = .91 + .085 * Math.sin(x * 2.3 + z * .33) + .048 * Math.sin(x * 4.4 - z * .74);
  return dune + bluff + ridge * folds * THREE.MathUtils.smoothstep(inside, .4, 1.9);
}

export function addCoastTerrain(coast, uniforms, atmosphere) {
  const geometry = new THREE.PlaneGeometry(1, 1, 64, 202);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const z = -157 + (.5 - positions.getY(i)) * 166;
    const inland = -.95 + 31 * (positions.getX(i) + .5) ** 1.8;
    const x = shoreX(z) + inland;
    positions.setXYZ(i, x, terrainHeight(x, z, inland), z);
  }
  geometry.computeVertexNormals();

  const terrain = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vWorld;
      varying vec3 vGround;
      varying vec3 vSlope;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vGround = position;
        vSlope = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      ${atmosphere}
      ${shoreline}
      ${duneTrail}
      varying vec3 vWorld;
      varying vec3 vGround;
      varying vec3 vSlope;
      void main() {
        float inland = vGround.x - shoreX(vGround.z);
        float flecks = noise(vGround.xz * 4.8);
        float dunes = noise(vGround.xz * vec2(1.25, .51));
        float damp = 1.0 - smoothstep(.01, .76, inland + (dunes - .5) * .24);
        vec3 sand = mix(vec3(.73, .56, .36), vec3(.082, .071, .063), night);
        sand = mix(sand, sand * vec3(.57, .64, .70), damp * .72);
        sand *= .89 + .13 * dunes + .045 * flecks;
        float foreland = smoothstep(-42.0, -23.0, vGround.z);
        float meadow = noise(vGround.xz * .46) * .73 + noise(vGround.xz * 1.63) * .27;
        float patches = smoothstep(.22, .76, meadow * .84 + dunes * .16);
        float grassCover = foreland * smoothstep(.8, 4.6, inland + 2.0 * (dunes - .5));
        float path = trailSand(vGround.xz, dunes);
        vec3 grass = mix(vec3(.228, .316, .164), vec3(.036, .053, .048), night);
        vec3 dryGrass = mix(vec3(.448, .422, .241), vec3(.062, .065, .055), night);
        grass = mix(dryGrass, grass, patches) * (.87 + .16 * flecks);
        sand = mix(sand, grass, grassCover * (.78 + .22 * patches) * (1.0 - path));
        sand *= 1.0 - path * .13 * smoothstep(.3, .65, flecks);

        vec3 normal = normalize(vSlope);
        float rock = smoothstep(.36, 1.38, vGround.y + .48 * (1.0 - normal.y) + .19 * dunes - .43 * foreland);
        float strata = noise(vGround.xz * vec2(1.5, .7) + vec2(vGround.y * 1.8, .0));
        vec3 slope = mix(vec3(.155, .235, .216), vec3(.019, .034, .053), night);
        vec3 stone = mix(vec3(.36, .386, .365), vec3(.041, .065, .10), night);
        vec3 ridge = mix(slope, stone, smoothstep(.25, .81, strata + .19 * (1.0 - normal.y)));

        vec3 light = normalize(vec3(-.56, .72, .35));
        float diffuse = max(dot(light, normal), 0.0);
        vec3 color = mix(sand, ridge, rock) * mix(.63 + .45 * diffuse, .61 + .32 * diffuse, night);
        float mist = .78 * smoothstep(25.0, 174.0, distance(cameraPosition, vWorld));
        color = mix(color, horizonColor(), mist);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  }));
  terrain.name = 'CoastalTerrain';
  terrain.position.y = seaLevel;
  coast.add(terrain);
  addDuneDetails(terrain, (x, z) => terrainHeight(x, z, x - shoreX(z)), uniforms, atmosphere);
}
