import * as THREE from 'three';

const flights = [
  {x: -2.6, y: 1.02, z: -26, crosswind: 10.7, offshore: 6.4, bearing: .54, speed: .37, start: .09, size: .62, rhythm: .31, offset: .15},
  {x: -3.4, y: .91, z: -33, crosswind: 12.5, offshore: 7.6, bearing: -.48, speed: .39, start: -.24, size: .53, rhythm: .27, offset: .72},
  {x: -4.9, y: .34, z: -42, crosswind: 13.3, offshore: 8.5, bearing: .36, speed: -.31, start: .56, size: .57, rhythm: .29, offset: .43},
];

function wingGeometry(positions, colors, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors.flatMap(color => color.toArray()), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createGullFlight(coast) {
  const white = new THREE.Color(0xebedf0);
  const grey = new THREE.Color(0x7e8c97);
  const charcoal = new THREE.Color(0x29333e);
  const innerWing = wingGeometry([
    .026, 0, -.067,      .026, 0, .066,
    .127, .013, -.093,  .124, .013, .081,
    .236, .022, -.071,  .236, .022, .028,
  ], [white, white, grey, white, grey, grey], [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  const outerWing = wingGeometry([
    0, 0, -.071,       0, 0, .028,
    .105, .013, -.074, .107, .013, .014,
    .196, .013, -.055, .195, .013, .003,
    .264, .001, .012,
  ], [grey, grey, grey, grey, charcoal, charcoal, charcoal], [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
  const feathers = new THREE.MeshStandardMaterial({side: THREE.DoubleSide, vertexColors: true, roughness: 1});
  const plumage = new THREE.MeshStandardMaterial({color: 0xe7e9ea, side: THREE.DoubleSide, roughness: 1});
  const billColor = new THREE.MeshStandardMaterial({color: 0xa68b55, roughness: .8});

  const body = new THREE.SphereGeometry(1, 12, 8).scale(.045, .035, .123);
  const head = new THREE.SphereGeometry(.029, 10, 8).translate(0, .021, -.112);
  const bill = new THREE.ConeGeometry(.013, .052, 8).rotateX(-Math.PI / 2).translate(0, .015, -.155);
  const tail = new THREE.BufferGeometry();
  tail.setAttribute('position', new THREE.Float32BufferAttribute([
    -.022, 0, .077, .022, 0, .077,
    -.038, .009, .174, .038, .009, .174,
  ], 3));
  tail.setIndex([0, 2, 1, 1, 2, 3]);
  tail.computeVertexNormals();

  const gulls = flights.map(flight => {
    const bird = new THREE.Group();
    bird.name = 'CoastalGull';
    bird.scale.setScalar(flight.size);
    bird.add(new THREE.Mesh(body, plumage), new THREE.Mesh(head, plumage), new THREE.Mesh(bill, billColor), new THREE.Mesh(tail, plumage));
    const wings = [1, -1].map(side => {
      const mount = new THREE.Group();
      mount.scale.x = side;
      const shoulder = new THREE.Mesh(innerWing, feathers);
      const wrist = new THREE.Mesh(outerWing, feathers);
      wrist.position.set(.236, .022, 0);
      shoulder.add(wrist);
      mount.add(shoulder);
      bird.add(mount);
      return {shoulder, wrist};
    });
    coast.add(bird);
    return {bird, wings, flight, sinBearing: Math.sin(flight.bearing), cosBearing: Math.cos(flight.bearing)};
  });

  return time => {
    for (const {bird, wings, flight, sinBearing, cosBearing} of gulls) {
      const turn = time * flight.speed + flight.start;
      const crosswind = Math.sin(turn);
      const offshore = Math.cos(turn);
      const lift = 1.7 * turn + flight.offset;
      const along = flight.crosswind * crosswind;
      const across = flight.offshore * offshore;
      bird.position.set(
        flight.x + along * cosBearing - across * sinBearing,
        flight.y + .16 * Math.sin(lift),
        flight.z + along * sinBearing + across * cosBearing,
      );

      // Point the body along its flight path and lean into turns.
      const alongSpeed = flight.crosswind * offshore * flight.speed;
      const acrossSpeed = -flight.offshore * crosswind * flight.speed;
      const vx = alongSpeed * cosBearing - acrossSpeed * sinBearing;
      const vz = alongSpeed * sinBearing + acrossSpeed * cosBearing;
      const vy = .272 * Math.cos(lift) * flight.speed;
      const speed = Math.hypot(vx, vz);
      const turnRate = flight.crosswind * flight.offshore * flight.speed ** 3 / (speed * speed);
      const bank = Math.atan2(speed * turnRate, 6);
      bird.rotation.set(Math.atan2(vy, speed), Math.atan2(-vx, -vz), bank, 'YXZ');

      const cycle = (time * flight.rhythm + flight.offset) % 1;
      const flap = THREE.MathUtils.smoothstep(cycle, .03, .14)
        * (1 - THREE.MathUtils.smoothstep(cycle, .34, .53));
      const beat = time * (14.7 + flight.offset * 2.4);
      const stroke = beat + .25 * Math.sin(beat);
      for (const {shoulder, wrist} of wings) {
        shoulder.rotation.z = .08 + flap * (.62 * Math.sin(stroke) - .09);
        wrist.rotation.z = -.045 + flap * (.35 * Math.sin(stroke - .88) - .09);
      }
    }
  };
}
