import * as THREE from 'three';
import {addCoastalPlanting} from './coast-planting.js';

const trailStart = -1.07;
const trailGrade = .145;
const trailBend = .52;
const trailWidth = .5;

export const duneTrail = `
  float duneTrailX(float z) {
    return ${trailStart} + ${trailGrade} * (-z - 12.0) + ${trailBend} * sin(.285 * (-z - 14.0));
  }
  float trailSand(vec2 p, float edgeNoise) {
    float edge = abs(p.x - duneTrailX(p.y)) + (edgeNoise - .5) * .35;
    return (1.0 - smoothstep(.27, ${trailWidth + .12}, edge)) * smoothstep(-45.0, -34.0, p.y);
  }
`;

function alongTrail(x, z) {
  const center = trailStart + trailGrade * (-z - 12) + trailBend * Math.sin(.285 * (-z - 14));
  return Math.abs(x - center) < trailWidth + .11;
}

function addGrass(terrain, heightAt, uniforms, atmosphere, random) {
  const positions = [];
  const bladeData = [];
  const faces = [];
  const patches = [
    [-3.9, -13, .83, 1.15], [-3.2, -20, 1.05, .89],
    [-1.77, -17, .84, .9], [-.9, -24, 1.12, .83],
    [.45, -13.4, .69, 1.1], [1.68, -17.5, .9, 1.2],
    [2.36, -23, 1.05, .9], [3.2, -31, 1.26, .82],
    [-3.4, -28, 1.18, .7], [-1.45, -33, 1.38, .69],
    [.2, -29, .86, .74], [4.25, -19, 1.2, 1],
    [-3.47, -2.07, .66, 1.02], [-1.58, -1.95, .49, .75],
    [-.55, -1.36, .53, .78], [.64, -1.74, .53, 1.03], [1.67, -1.15, .54, .74],
    [-1.62, -3.62, .55, .9], [-.08, -2.8, .58, .91],
    [1.03, -3.53, .59, .92], [2.43, -3.17, .59, .85],
    [-3.14, -4.68, .63, .83], [.56, -4.79, .69, .84],
  ];
  for (const [centerX, centerZ, radius, height] of patches) {
    for (let tuft = 0; tuft < 13; tuft++) {
      const angle = random() * Math.PI * 2;
      const offset = Math.sqrt(random()) * radius;
      const rootX = centerX + Math.cos(angle) * offset;
      const rootZ = centerZ + Math.sin(angle) * offset * 1.4;
      if (alongTrail(rootX, rootZ)) continue;
      const tuftHeight = (.65 + .6 * random()) * height;
      const hue = random();
      for (let leaf = 0; leaf < 10; leaf++) {
        const x = rootX + (random() - .5) * .22;
        const z = rootZ + (random() - .5) * .22;
        const y = heightAt(x, z) - .026;
        const direction = random() * Math.PI * 2;
        const dx = Math.cos(direction);
        const dz = Math.sin(direction);
        const length = (.15 + .23 * random()) * tuftHeight;
        const lean = (.10 + .15 * random()) * tuftHeight;
        const half = (.018 + .013 * random()) * tuftHeight;
        const start = positions.length / 3;
        positions.push(
          x - dz * half, y, z + dx * half,
          x + dz * half, y, z - dx * half,
          x + dx * lean * .35 - dz * half * .61, y + length * .59, z + dz * lean * .35 + dx * half * .61,
          x + dx * lean * .35 + dz * half * .61, y + length * .59, z + dz * lean * .35 - dx * half * .61,
          x + dx * lean, y + length, z + dz * lean,
        );
        bladeData.push(0, hue, 0, hue, .34, hue, .34, hue, 1, hue);
        faces.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('bladeData', new THREE.Float32BufferAttribute(bladeData, 2));
  geometry.setIndex(faces);
  const grass = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float time;
      attribute vec2 bladeData;
      varying vec2 vBlade;
      varying vec3 vWorld;
      void main() {
        vec3 p = position;
        float breeze = sin(time * 1.85 + position.x * .94 + position.z * .53) * .075
          + sin(time * 3.8 + position.z) * .021;
        p.xz += vec2(.92, -.39) * (.055 + breeze) * bladeData.x;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        vBlade = bladeData;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      ${atmosphere}
      varying vec2 vBlade;
      varying vec3 vWorld;
      void main() {
        vec3 dayRoot = mix(vec3(.086, .122, .049), vec3(.164, .177, .079), vBlade.y);
        vec3 dayTip = mix(vec3(.31, .39, .158), vec3(.61, .51, .267), vBlade.y);
        vec3 root = mix(dayRoot, vec3(.018, .026, .028), night);
        vec3 tip = mix(dayTip, vec3(.071, .09, .086), night);
        vec3 color = mix(root, tip, vBlade.x);
        float mist = smoothstep(23.0, 72.0, distance(cameraPosition, vWorld)) * .24;
        gl_FragColor = vec4(mix(color, horizonColor(), mist), 1.0);
      }
    `,
  }));
  grass.name = 'DuneGrass';
  terrain.add(grass);
}

function addStones(terrain, heightAt, random) {
  const stones = [
    [-5.02, -5.75, .63], [-4.72, -5.49, .24], [-5.24, -6.16, .27],
    [-1.34, -6.38, .49], [-1.04, -6.18, .25], [-.97, -6.54, .17],
    [-5.9, -9.58, .73], [-5.64, -9.18, .36], [-5.36, -9.46, .25],
    [-3.85, -8.75, .42], [-3.56, -8.72, .22], [-.53, -10.9, .57],
    [-.26, -10.7, .24], [.05, -10.91, .13], [1.54, -8.05, .48],
    [-8.38, -15.77, .67], [-8.7, -15.96, .3], [-7.98, -15.91, .19],
    [-5.22, -15.28, .52], [-5.5, -14.94, .25], [-6.24, -23.45, .64],
    [-6.57, -23.6, .21], [-4.38, -24.29, .38],
    [-3.05, -16.5, .59], [-3.44, -16.1, .3], [-2.77, -17.1, .24],
    [-1.33, -21.6, .36], [-.98, -22, .22], [-1.51, -22.1, .17],
    [1.49, -19.5, .51], [1.98, -19.9, .32], [1.69, -20.35, .19],
    [2.94, -28.6, .52], [2.52, -27.9, .24], [2.83, -30.4, .27],
    [-4.2, -26, .42], [-3.82, -26.65, .26], [-3.49, -26.3, .22],
    [-3.4, -2.64, .49], [-3.14, -2.54, .22], [-3.71, -2.78, .17],
    [-2.98, -1.3, .28], [-1.83, -2.63, .27], [-1.86, -3.54, .17],
    [-1.53, -1.24, .42], [-1.25, -1.41, .19],
    [-.35, -3.03, .52], [-.07, -2.87, .21], [-.63, -3.11, .17],
    [.86, -1.74, .38], [1.14, -1.65, .21], [1.46, -1.44, .18],
    [1.49, -3.68, .60], [1.16, -3.89, .22], [1.89, -3.79, .23],
    [2.64, -4.25, .44], [2.88, -4.48, .21],
    [-1.51, -4.32, .45], [-1.29, -4.42, .18],
  ];
  const geometry = new THREE.IcosahedronGeometry(.5, 1);
  const corners = geometry.attributes.position;
  for (let i = 0; i < corners.count; i++) {
    const x = corners.getX(i), y = corners.getY(i), z = corners.getZ(i);
    const shape = 1 + .19 * Math.sin(x * 13 + y * 8 - z * 5) + .11 * Math.cos(z * 16 + y * 7);
    corners.setXYZ(i, x * shape, y * shape, z * shape);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({roughness: .93, flatShading: true});
  const rocks = new THREE.InstancedMesh(geometry, material, stones.length);
  const pose = new THREE.Object3D();
  const palette = [0xa49e8c, 0xb4aa93, 0x929b90, 0xb9ad99, 0x8d877b];
  const tint = new THREE.Color();
  stones.forEach(([x, z, width], i) => {
    pose.scale.set(width, width * (.43 + .22 * random()), width * (.64 + .42 * random()));
    pose.position.set(x, heightAt(x, z) + pose.scale.y * .19, z);
    pose.rotation.set(.11 * random(), random() * Math.PI * 2, .17 * (random() - .5));
    pose.updateMatrix();
    rocks.setMatrixAt(i, pose.matrix);
    rocks.setColorAt(i, tint.set(palette[Math.floor(random() * palette.length)]));
  });
  rocks.name = 'DuneStones';
  terrain.add(rocks);
}

export function addDuneDetails(terrain, heightAt, uniforms, atmosphere) {
  let seed = 34561;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  addGrass(terrain, heightAt, uniforms, atmosphere, random);
  addStones(terrain, heightAt, random);
  addCoastalPlanting(terrain, heightAt, alongTrail, random);
}
