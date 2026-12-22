import * as THREE from 'three';

const flowerColors = {
  lavender: [0x8b86a2, 0x9893ab, 0xaaa4b4, 0x787c99],
  daisies: [0xe6dfc9, 0xdad5be, 0xece7d8, 0xd6d0b2],
  thrift: [0xa88088, 0xb68e9b, 0xc2a2a7, 0xb2999a],
};

const beds = [
  // Plant the main slope as well as the ground revealed when the room tilts.
  {x: -4.7, z: -5.8, width: 1.28, depth: 1.18, species: 'thrift'},
  {x: -3.45, z: -7.6, width: .81, depth: 1.27, species: 'daisies'},
  {x: -1.15, z: -5.4, width: .83, depth: 1.36, species: 'lavender'},
  {x: .52, z: -6.8, width: 1.28, depth: 1.1, species: 'daisies'},
  {x: -6.65, z: -9.2, width: 1.43, depth: 1.65, species: 'lavender'},
  {x: -4.05, z: -11.4, width: 1.3, depth: 1.2, species: 'thrift'},
  {x: -.26, z: -9.6, width: 1.08, depth: 1.31, species: 'thrift'},
  {x: 1.6, z: -11.7, width: .94, depth: 1.57, species: 'lavender'},
  {x: -9.9, z: -14.1, width: 1.95, depth: 1.41, species: 'daisies'},
  {x: -7.16, z: -14.5, width: 1.54, depth: 1.24, species: 'thrift'},
  {x: -5.21, z: -15.85, width: 1.22, depth: 1.4, species: 'lavender'},
  {x: -2.55, z: -15.1, width: 1.09, depth: 1.29, species: 'daisies'},
  {x: .94, z: -15.65, width: 1.13, depth: 1.67, species: 'thrift'},
  {x: 2.76, z: -17.6, width: 1.4, depth: 1.45, species: 'daisies'},
  {x: -6.15, z: -21.2, width: 1.46, depth: 1.65, species: 'thrift'},
  {x: -3.85, z: -21.3, width: 1.22, depth: 1.55, species: 'daisies'},
  {x: -1.74, z: -21.9, width: 1.23, depth: 1.75, species: 'lavender'},
  {x: -.03, z: -26.3, width: .99, depth: 1.6, species: 'thrift'},
  {x: 2.38, z: -24.5, width: 1.13, depth: 1.74, species: 'daisies'},
  {x: -4.4, z: -28.1, width: 1.74, depth: 1.3, species: 'lavender'},
  {x: -3.75, z: -3.6, width: .87, depth: 1.1, species: 'lavender'},
  {x: -3.09, z: -1.67, width: .51, depth: .69, species: 'daisies'},
  {x: -1.85, z: -2.15, width: .48, depth: .61, species: 'lavender'},
  {x: -1.52, z: -1.38, width: .68, depth: .75, species: 'thrift'},
  {x: -.35, z: -1.09, width: .64, depth: .79, species: 'daisies'},
  {x: .82, z: -1.51, width: .76, depth: .82, species: 'lavender'},
  {x: 1.92, z: -1.47, width: .72, depth: .85, species: 'thrift'},
  {x: -1.71, z: -2.96, width: .78, depth: 1.03, species: 'daisies'},
  {x: -.63, z: -2.75, width: .69, depth: .86, species: 'lavender'},
  {x: .55, z: -2.97, width: .72, depth: .89, species: 'thrift'},
  {x: 1.74, z: -3.18, width: .89, depth: .96, species: 'daisies'},
  {x: 2.78, z: -3.84, width: .83, depth: 1.02, species: 'lavender'},
  {x: -1.82, z: -3.92, width: .52, depth: .72, species: 'thrift'},
  {x: -.82, z: -4.28, width: .89, depth: .85, species: 'thrift'},
  {x: .32, z: -4.54, width: .79, depth: .9, species: 'daisies'},
  {x: 1.57, z: -4.79, width: 1.02, depth: 1.06, species: 'lavender'},
];

function createFoliage() {
  const points = [];
  const indices = [];
  const count = 11;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    const reach = .27 + .17 * (i % 3) / 2;
    const rise = .18 + .23 * (i % 4) / 3;
    const side = .042 + .019 * (i % 3);
    const start = points.length / 3;
    points.push(
      x * .04, 0, z * .04,
      x * reach * .59 - z * side, rise * .58, z * reach * .59 + x * side,
      x * reach * .55, rise * .73, z * reach * .55,
      x * reach * .59 + z * side, rise * .58, z * reach * .59 - x * side,
      x * reach, rise * .78, z * reach,
    );
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3,
      start + 1, start + 4, start + 2, start + 2, start + 4, start + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createDaisy() {
  const points = [];
  const colors = [];
  const indices = [];
  const disk = new THREE.Color(0xb09847);
  const petalBase = new THREE.Color(0xe0d7ba);
  const petalTip = new THREE.Color(0xf5f0e5);
  const count = 16;
  for (let i = 0; i < count; i++) {
    const angle = (i + .15 * Math.sin(i * 2.5)) * Math.PI * 2 / count;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    const spread = .09 + .035 * ((i * 7) % 5) / 4;
    const reach = .73 + .24 * ((i * 11) % 7) / 6;
    const droop = -.025 - .12 * ((i * 3) % 7) / 6;
    const start = points.length / 3;
    points.push(
      x * .29, -.032, z * .29,
      x * reach * .69 - z * spread, .01, z * reach * .69 + x * spread,
      x * reach, droop, z * reach,
      x * reach * .76 + z * spread, -.007, z * reach * .76 - x * spread,
      x * .34, .025, z * .34,
    );
    colors.push(...disk, ...petalTip, ...petalTip, ...petalTip, ...petalBase);
    indices.push(start, start + 1, start + 4, start, start + 4, start + 3,
      start + 4, start + 1, start + 2, start + 4, start + 2, start + 3);
  }
  const center = points.length / 3;
  points.push(0, .114, 0);
  colors.push(...disk);
  for (let i = 0; i < count; i++) indices.push(center, ((i + 1) % count) * 5, i * 5);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createCluster(spike) {
  const points = [];
  const colors = [];
  const unit = new THREE.IcosahedronGeometry(1).getAttribute('position');
  const count = spike ? 23 : 19;
  for (let i = 0; i < count; i++) {
    const fraction = i / (count - 1);
    const angle = i * 2.39996;
    const radius = spike ? (.15 + .29 * Math.sin(Math.PI * fraction)) : .75 * Math.sqrt(1 - fraction ** 2);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = spike ? .11 + fraction * 2.18 : .12 + fraction * .62;
    const floretWidth = spike ? .17 + .08 * (1 - fraction) : .21 + .07 * (i % 3) / 2;
    const floretHeight = spike ? .23 : .17 + .055 * (i % 4) / 3;
    const brightness = .66 + .30 * ((i * 13) % 17) / 16;
    for (let vertex = 0; vertex < unit.count; vertex++) {
      points.push(x + unit.getX(vertex) * floretWidth,
        y + unit.getY(vertex) * floretHeight, z + unit.getZ(vertex) * floretWidth * .92);
      colors.push(brightness, brightness, brightness);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function addCoastalPlanting(terrain, heightAt, alongTrail, random) {
  const planting = [];
  const counts = {lavender: 0, daisies: 0, thrift: 0};
  for (const {x, z, width, depth, species} of beds) {
    const nearWindow = z > -5;
    const density = nearWindow ? 17 : 22;
    for (let i = 0; i < density; i++) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * (.84 + .16 * Math.sin(angle * 3 + z));
      const rootX = x + Math.cos(angle) * width * radius;
      const rootZ = z + Math.sin(angle) * depth * radius;
      if (alongTrail(rootX, rootZ)) continue;
      const base = heightAt(rootX, rootZ) - .024;
      const height = .18 + .24 * random();
      const flowering = random() < (nearWindow ? .63 : .78) - .47 * radius;
      if (flowering) counts[species]++;
      planting.push({x: rootX, y: base, z: rootZ, height, species, flowering});
    }
  }
  const bloomCount = counts.lavender + counts.daisies + counts.thrift;
  const foliageMaterial = new THREE.MeshStandardMaterial({side: THREE.DoubleSide, roughness: .92});
  const stemMaterial = new THREE.MeshStandardMaterial({color: 0x78816a, roughness: 1});
  const bloomMaterial = new THREE.MeshStandardMaterial({side: THREE.DoubleSide, roughness: .92, vertexColors: true});
  const foliage = new THREE.InstancedMesh(createFoliage(), foliageMaterial, planting.length);
  const stem = new THREE.CylinderGeometry(.004, .009, 1, 5).translate(0, .5, 0);
  const stems = new THREE.InstancedMesh(stem, stemMaterial, bloomCount);
  const blooms = {
    lavender: new THREE.InstancedMesh(createCluster(true), bloomMaterial, counts.lavender),
    daisies: new THREE.InstancedMesh(createDaisy(), bloomMaterial, counts.daisies),
    thrift: new THREE.InstancedMesh(createCluster(false), bloomMaterial, counts.thrift),
  };
  const pose = new THREE.Object3D();
  const tint = new THREE.Color();
  const green = [0x6c846c, 0x8b947c, 0x647a64, 0x9a9e84, 0x798369];
  const headIndex = {lavender: 0, daisies: 0, thrift: 0};
  let stemIndex = 0;
  for (const [index, {x, y, z, height, species, flowering}] of planting.entries()) {
    pose.position.set(x, y, z);
    const leafScale = flowering ? .59 + .51 * random() : .95 + .48 * random();
    pose.scale.set(leafScale, leafScale * (.47 + .26 * random()), leafScale * (.78 + .25 * random()));
    pose.rotation.set(0, random() * Math.PI * 2, 0);
    pose.updateMatrix();
    foliage.setMatrixAt(index, pose.matrix);
    foliage.setColorAt(index, tint.set(green[index % green.length]));
    if (!flowering) continue;

    pose.scale.set(1, height, 1);
    pose.rotation.set(.36 * (random() - .5), 0, .46 * (random() - .5));
    pose.updateMatrix();
    stems.setMatrixAt(stemIndex++, pose.matrix);
    pose.position.set(0, 1, 0).applyMatrix4(pose.matrix);
    const radius = (species === 'daisies' ? .038 : .031) + .025 * random();
    pose.scale.set(radius, radius * (.78 + .38 * random()), radius * (.81 + .24 * random()));
    pose.rotation.set(.38 * (random() - .5), random() * Math.PI * 2, .5 * (random() - .5));
    pose.updateMatrix();
    const batch = blooms[species];
    const i = headIndex[species]++;
    const palette = flowerColors[species];
    batch.setMatrixAt(i, pose.matrix);
    batch.setColorAt(i, tint.set(palette[Math.floor(random() * palette.length)]));
  }
  foliage.name = 'DuneFoliage';
  stems.name = 'WildflowerStems';
  const wildflowers = new THREE.Group();
  wildflowers.name = 'CoastalWildflowers';
  for (const [species, batch] of Object.entries(blooms)) {
    batch.name = species;
    wildflowers.add(batch);
  }
  terrain.add(foliage, stems, wildflowers);
}
