import * as THREE from 'three';

// Stable brush marks across reloads, independent of the physics simulation.
export function seededRandom(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
}

export function paintSurface(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const random = seededRandom(431);
  paint(ctx, random);
  const pixels = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - .5) * 16;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const width = 3072;
const height = 1024;
const start = -1;
const arc = 4;
const sunX = (.30 - start) * width / arc;
const sunY = 413;

function valley(ctx, random, lights) {
  function wash(top, bottom, stops) {
    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    return gradient;
  }
  function dab(x, y, w, h, color, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
    ctx.fill();
  }
  function shape(color, ...points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = wash(0, 508, [[0,'#1d4564'],[.32,'#42748c'],[.57,'#d89281'],
    [.75,'#fe9853'],[.91,'#ffcb71'],[1,'#ffebae']]);
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 252);
  glow.addColorStop(0, '#fffcd5');
  glow.addColorStop(.24, '#ffe086df');
  glow.addColorStop(1, '#ffbe5800');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 180; i++) {
    const x = random() * width, y = 160 + random() * 290;
    for (let j = 0; j < 24; j++) {
      const t = random();
      dab(x + t * 144, y - t * 10 + random() * 13, random() * 48, 1 + random() * 4,
        j < 8 ? '#91495013' : '#ffe59d17', -.06);
    }
  }
  dab(sunX, sunY, 29, 29, '#fffee1');
  for (let layer = 0; layer < 4; layer++) {
    const ridge = [];
    let noise = 0;
    for (let x = 0; x <= width; x += 2) {
      noise = noise * .94 + (random() - .5) * (4 - layer);
      const u = x + layer * 307;
      const y = 418 + layer * 23 + noise + (4 - layer) *
        (6 * Math.sin(u / 63) + 3 * Math.cos(u / 29) + 1.5 * Math.sin(u / 10)) +
        41 * Math.exp(-(((x - sunX) / 115) ** 2));
      ridge.push([x, y]);
    }
    shape(wash(391, 535, [[0,['#ba7275','#865166','#634156','#334955'][layer]],[1,'#ffbc74']]),
      ...ridge, [width, height], [0, height]);
  }
  function cypress(x, y, h) {
    ctx.fillStyle = '#532e37';
    ctx.fillRect(x - 1, y - h * .75, 2, h * .78);
    dab(x, y - h * .53, h * .085, h * .48, '#203943', .045);
    for (let i = 0; i < h; i++) {
      const t = random(), side = random() - .54;
      dab(x + h * side * Math.sin(t * Math.PI) * .17, y - h * (.09 + .9 * t),
        h * .023, h * .045, side < -.22 ? '#938040' : '#314a42');
    }
  }
  function house(x, y, s, tower) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    const h = tower ? 46 : 19;
    shape('#ffe19a', [-15,0],[-14,-h],[2,-h],[4,0]);
    shape('#ad5640', [4,0],[2,-h],[15,-h + 3],[15,0]);
    shape('#7a2c39', [-18,-h],[tower ? -4 : -8,-h - (tower ? 25 : 11)],[18,-h + 4],[3,-h]);
    shape('#d25730', [-18,-h],[tower ? -4 : -8,-h - (tower ? 25 : 11)],[4,-h]);
    for (let dy = h - 5; dy > 4; dy -= 13) {
      ctx.fillStyle = '#63303b';
      for (const dx of [-11,-4,8]) {
        ctx.fillRect(dx, -dy, 3, 6);
        if (dx !== -4) lights.push([x+(dx+1.5)*s, y-(dy-3)*s]);
      }
    }
    ctx.restore();
  }
  const slope = x => 509 + Math.sin(x / 88) * 10 + Math.cos(x / 41) * 5;
  for (let x = 0; x < width; x += 2) {
    dab(x, slope(x) - random() * 9, 3 + random() * 7, random() * 8, random() < .4 ? '#b47b36' : '#695539');
  }
  for (const x of [65,445,720,1040,1510,1870,2550,2800]) {
    for (let j = 0; j < 8; j++) {
      const pos = x + random() * 136;
      cypress(pos, slope(pos), 13 + random() * 64);
    }
    const homes = 3 + Math.floor(random() * 6);
    for (let j = 0; j < homes; j++) {
      const pos = x + j * 17;
      house(pos, slope(pos) + 4, .45 + random() * .52, j === 2 && homes > 4);
    }
  }
  const field = wash(490, 730, [[0,'#f1ae44'],[.34,'#c77333'],[1,'#5c2730']]);
  const rows = [];
  for (let x = 0; x <= width; x += 2) rows.push([x, slope(x)]);
  shape(field, ...rows, [width, height], [0, height]);
  // Fan the vine rows out from the villages; give each row a sunlit and a shaded side.
  for (let i = 0; i < width / 19; i++) {
    const x = i * 19;
    const dx = (x - 1100) * .004;
    for (let j = 0; j < 188; j++) {
      const depth = j * .45 + j * j * .013;
      const size = 2.4 + depth * .107;
      const px = x + dx * depth, py = slope(x) + depth;
      if (px < -2*size || px > width+2*size || py > height+2*size) break;
      dab(px + size * .5, py + 2, size * 1.6, size, '#562632');
      dab(px, py, size * 1.28, size, i % 4 ? '#48502a' : '#953931');
      for (let k = 0; k < 3; k++) dab(px + (random() - .6) * size * 2, py - random() * size,
        size * .43, size * .31, random() > .54 ? '#d69222' : '#9d8028', -.4);
    }
  }
  for (const x of [749,786,1189,1215,1540,1768,2310,2680]) cypress(x, 645, 155 + random() * 121);
}

export function createValley() {
  const lights = [];
  const map = paintSurface(width, height, (ctx, random) => valley(ctx, random, lights));
  const radius = 16;
  // Reverse the sweep so the panorama reads from left to right from inside the room.
  const geometry = new THREE.CylinderGeometry(radius, radius, radius * arc * height / width,
    128, 1, true, -Math.PI / 2 - start, -arc);
  const sky = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({map, toneMapped:false}));
  sky.position.y = 1.32;
  const random = seededRandom(236);
  for (let i=0; i<680; i++) lights.push([random()*width, random()*345]);
  function onHorizon(x,y) {
    const angle = start + x*arc/width;
    const r = radius-.06;
    return [-r*Math.cos(angle), r*(height/2-y)*arc/width, -r*Math.sin(angle)];
  }
  const points = new THREE.BufferGeometry();
  points.setAttribute('position',new THREE.Float32BufferAttribute(lights.flatMap(([x,y])=>onHorizon(x,y)),3));
  const lanterns = new THREE.PointsMaterial({color:0xffe6ac, size:.067, transparent:true, toneMapped:false});
  sky.add(new THREE.Points(points,lanterns));
  const moon = new THREE.Mesh(new THREE.CircleGeometry(.59,48),new THREE.MeshBasicMaterial({
    color:0xfff3cf, transparent:true, toneMapped:false,
  }));
  moon.position.set(...onHorizon(sunX,sunY));
  moon.lookAt(0,0,0);
  sky.add(moon);
  const dusk = new THREE.Color(0x5367a9);
  const sunset = new THREE.Color(0xffffff);
  function setNight(amount) {
    sky.material.color.lerpColors(sunset,dusk,amount);
    moon.material.opacity = lanterns.opacity = amount;
    moon.visible = amount > .001;
  }
  return {sky,setNight};
}
