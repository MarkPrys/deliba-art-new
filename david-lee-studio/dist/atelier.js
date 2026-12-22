import * as THREE from 'three';
import {paintSurface, seededRandom} from './alazani.js';

const walnut = 0x643a2d, iron = 0x243546, gold = 0xe7a545, blue = 0x20647a;
const swatches = {
  Table_Large:walnut, Trolly:blue, Drawers:0x367578, Shelves:0x774632,
  Armchair:0xaa2244, Stepladder:0xd08b39, Easel:0xbf7438, Radiator:0x486766,
  Storage_01:0xda9639, Storage_02:0xa73637, Storage_03:0x215464,
  Lamp_01001:iron, Lamp_02:0x9b273a, Lamp_03:gold, Plant_Pot:0xcc5633,
  Wall_02:0xde9f64,
};

export function furnitureFinish(name) {
  const pigments = [blue, gold, 0x9a1f37, 0x597346];
  const color = name.startsWith('Bottle') ? pigments[Number(name.slice(-2)) % 4] : swatches[name];
  return new THREE.MeshStandardMaterial({color:color ?? walnut, roughness:.74, envMapIntensity:.22});
}

function plaster(ctx, random) {
  ctx.fillStyle = '#eaba82';
  ctx.fillRect(0,0,512,512);
  for (let i=0; i<18000; i++) {
    const size = i<400 ? 72 : i<5000 ? 13 : 3;
    ctx.fillStyle = random()<.45 ? '#9939140e' : '#fffad924';
    ctx.fillRect(random()*512,random()*512,random()*size,random()*size*1.6);
  }
}

function tiles(ctx, random) {
  ctx.fillStyle = '#834539';
  ctx.fillRect(0,0,512,512);
  for (let x=0; x<512; x+=64) for (let y=0; y<512; y+=64) {
    ctx.fillStyle = ['#d98c56','#bd6843','#ae573c','#cc784d'][Math.floor(random()*4)];
    ctx.fillRect(x+1,y+1,62,62);
    ctx.fillStyle = '#ffd8a750';
    ctx.fillRect(x+1,y+1,61,1);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.PI/4);
    ctx.fillStyle = '#3b4650';
    ctx.fillRect(-6,-6,12,12);
    ctx.restore();
  }
}

function kilim(ctx) {
  ctx.fillStyle='#871839';
  ctx.fillRect(0,0,768,480);
  function diamond(x,y,r,color) {
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.moveTo(x-r,y);
    ctx.lineTo(x,y-r);
    ctx.lineTo(x+r,y);
    ctx.lineTo(x,y+r);
    ctx.fill();
  }
  for (let x=24; x<768; x+=48) for (let y=24; y<480; y+=48) {
    diamond(x,y,17,'#e3a652');
    diamond(x,y,11,'#223a51');
    diamond(x,y,5,'#fff0b0');
  }
  ctx.strokeStyle='#e7ae65';
  ctx.lineWidth=7;
  ctx.strokeRect(51,51,666,378);
  for (const x of [180,384,588]) {
    diamond(x,240,116,'#ebb05f');
    diamond(x,240,104,'#15455a');
    diamond(x,240,67,'#d2773a');
    diamond(x,240,55,'#932240');
    diamond(x,240,27,'#f9d986');
  }
}

export function buildAtelier(room) {
  const random = seededRandom(57);
  const wood = new THREE.MeshStandardMaterial({roughness:.78, envMapIntensity:.23});
  const stone = new THREE.MeshStandardMaterial({map:paintSurface(512,512,plaster),envMapIntensity:.3});
  const batches = new Map();
  const box = new THREE.BoxGeometry();
  const beam = new THREE.BoxGeometry();
  const ball = new THREE.SphereGeometry(1,10,7);
  const ring = new THREE.TorusGeometry(1,.065,5,24);
  const stamp = new THREE.Object3D();
  function add(shape, color, x,y,z, w,h,d, rz=0, ry=0) {
    if (!batches.has(shape)) batches.set(shape, []);
    stamp.position.set(x,y,z);
    stamp.scale.set(w,h,d);
    stamp.rotation.set(0,ry,rz,'YXZ');
    stamp.updateMatrix();
    batches.get(shape).push([stamp.matrix.clone(),new THREE.Color(color)]);
  }
  function surface(geometry,material,x,y,z) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.receiveShadow = true;
    room.add(mesh);
    return mesh;
  }
  const floor = paintSurface(512,512,tiles);
  floor.wrapS = floor.wrapT = THREE.RepeatWrapping;
  floor.repeat.set(5,4);
  floor.anisotropy = 4;
  surface(new THREE.BoxGeometry(16,.18,12.8),new THREE.MeshStandardMaterial({map:floor,envMapIntensity:.16}),
    -.65,-.09,1.3);
  const ceiling = new THREE.Group();
  room.add(ceiling);
  ceiling.add(surface(new THREE.BoxGeometry(8.26,.14,5.36),stone,0,3.35,.24));
  for (const z of [-2.32,-1.03,.26,1.55,2.84]) {
    add(beam,walnut,0,3.19,z,8.24,.19,.16);
    add(beam,gold,0,3.09,z,8.24,.016,.055);
  }
  const rug = new THREE.MeshStandardMaterial({map:paintSurface(768,480,kilim),envMapIntensity:.15});
  surface(new THREE.BoxGeometry(3.21,.012,2),rug,-1.28,.006,-.07);
  surface(new THREE.BoxGeometry(2.56,.012,1.12),rug,-1.31,.006,2.05);
  const wall = surface(new THREE.BoxGeometry(.22,3.3,3.8),stone,-4.17,1.65,1);
  wall.castShadow = true;
  add(box,walnut,-4,.09,1,.12,.18,3.8);
  add(box,blue,-4.037,.27,1,.07,.17,3.8);
  add(box,gold,-3.99,.366,1,.035,.02,3.8);
  add(box,walnut,-4.02,3.15,1,.25,.23,3.8);

  function column(x,z) {
    add(box,blue,x,1.6,z,.17,3.2,.17);
    for (const y of [.15,2.54,3.13]) {
      add(box,walnut,x,y,z,.27,.25,.27);
      for (const edge of [-.13,.13]) add(box,gold,x,y+edge,z,.29,.03,.29);
    }
    for (const side of [-1,1]) add(box,gold,x+side*.063,1.35,z+.088,.012,2.13,.01);
  }
  function arch(x,z,span,angle) {
    const r=span/2;
    const curve=new THREE.Shape();
    curve.moveTo(-r,0);
    curve.bezierCurveTo(-r,.68,r,.68,r,0);
    curve.lineTo(r,.87);
    curve.lineTo(-r,.87);
    curve.closePath();
    const lintel=surface(new THREE.ExtrudeGeometry(curve,{depth:.2,bevelEnabled:false,curveSegments:32}),
      stone,x,2.43,z);
    lintel.rotation.y=angle;
    lintel.castShadow=true;
    add(box,walnut,x,3.25,z,span,.17,.27,0,angle);
    add(box,blue,x,3.09,z,span,.09,.23,0,angle);
  }
  column(-4.04,-.87);
  arch(-4.22,-2.86,3.98,Math.PI/2);
  for (const x of [-4.04,-1.35,1.35,4.04]) column(x,-4.85);
  for (const x of [-2.7,0,2.7]) arch(x,-4.95,2.7,0);
  for (const x of [-1.35,1.35,4.04]) {
    column(x,-2.38);
    add(box,walnut,x,3.2,-3.58,.18,.23,2.65);
  }
  function railing(x,z,length,side) {
    const yaw=side ? Math.PI/2 : 0;
    const place=(shape,color,u,y,w,h,d)=>add(shape,color,x+(side?0:u),y,z-(side?u:0),w,h,d,0,yaw);
    for (const y of [.12,.76]) place(box,iron,0,y,length,.045,.045);
    place(box,walnut,0,.81,length,.06,.085);
    const count=Math.round(length/.32);
    for (let i=0;i<count;i++) {
      const u=length*((i+.5)/count-.5);
      place(box,iron,u,.44,.02,.64,.02);
      for (const y of [.29,.59]) place(ring,iron,u,y,.122,.147,.13);
      place(ball,gold,u,.44,.034,.034,.034);
    }
  }
  railing(-5.3,-1.05,7.88,true);
  railing(-.65,-4.99,9.3,false);
  railing(4,-3.68,2.6,true);

  const vessel = new THREE.LatheGeometry([[0,0],[.12,0],[.19,.17],[.17,.29],[.1,.38],[.13,.41],
    [.13,.44],[.085,.44],[.08,.38],[0,.31]].map(p=>new THREE.Vector2(...p)),24);
  function vine(x,z,scale) {
    add(vessel,0xbe4e2c,x,0,z,scale,scale,scale);
    add(box,walnut,x,1.55,z,.032,2.35,.032,-.021);
    for (let i=0;i<78;i++) {
      const t=i/78;
      const a=i*2.39;
      const radius=.07+random()*.14;
      add(ball,[0x365235,0x75802b,0x989130,0x184439][i%4],x+Math.sin(a)*radius,
        .4*scale+t*(2.45-.4*scale),z+Math.cos(a)*radius,.113,.061,.031,Math.sin(a),a);
    }
    for (const y of [.9,1.65,2.26]) for (let i=0;i<16;i++) {
      const r=.014+i*.003;
      add(ball,i%2 ? 0x702043 : 0x482039,x+.21+Math.cos(i*2.4)*r,y+i*.011,
        z+.12+Math.sin(i*2.4)*r,.032,.039,.032);
    }
  }
  vine(-4.24,-1.09,1.28);
  vine(-3.78,-4.58,1.7);
  vine(1.59,-4.57,1.35);
  vine(3.71,-2.52,1.5);
  // One draw per geometry, including the individual grapes and wrought iron loops.
  for (const [geometry, items] of batches) {
    const mesh = new THREE.InstancedMesh(geometry,wood,items.length);
    items.forEach(([matrix,color],index)=>{
      mesh.setMatrixAt(index,matrix);
      mesh.setColorAt(index,color);
    });
    mesh.receiveShadow=mesh.castShadow=true;
    (geometry===beam ? ceiling : room).add(mesh);
  }
  return ceiling;
}

export function hangCollection(room, textures) {
  const spots = [
    // The easel faces the visitor; the other two canvases face into the room.
    [2.28,1.34,-1.94,0,.98],
    [4.015,1.69,.13,-Math.PI/2,1.23],
    [4.015,1.69,1.63,-Math.PI/2,1.23],
  ];
  const edge = furnitureFinish('Easel');
  const geometry = new THREE.BoxGeometry(1,1,.04);
  const canvases = spots.slice(0,textures.length-1).map(([x,y,z,angle])=>{
    const face = new THREE.MeshBasicMaterial({toneMapped:false});
    const canvas = new THREE.Mesh(geometry,[edge,edge,edge,edge,face,edge]);
    canvas.position.set(x,y,z);
    canvas.rotation.y=angle;
    if(angle===0) canvas.rotation.x=-.14;
    canvas.castShadow=true;
    room.add(canvas);
    return canvas;
  });
  return index => canvases.forEach((canvas,i)=>{
    const map = textures[(index+i+1)%textures.length];
    canvas.visible=Boolean(map);
    if(!map)return;
    const ratio = map.image.width*map.repeat.x/(map.image.height*map.repeat.y);
    const size = spots[i][4];
    canvas.material[4].map=map;
    canvas.scale.set(size*Math.min(1,ratio),size*Math.min(1,1/ratio),1);
  });
}
