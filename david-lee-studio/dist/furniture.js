import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

function board(x,y,z,w,h,d,angle=0) {
  return new THREE.BoxGeometry(w,h,d).rotateZ(angle).translate(x,y,z);
}

function turned(x,y,z,top,base,h) {
  return new THREE.CylinderGeometry(top,base,h,20).translate(x,y,z);
}

function oval(x,y,z,w,h,d) {
  return new THREE.SphereGeometry(1,20,12).scale(w,h,d).translate(x,y,z);
}

function legs(x,z,height,radius) {
  return [-x,x].flatMap(dx=>[-z,z].map(dz=>turned(dx,height/2,dz,radius,radius*.7,height)));
}

export function createFurniture() {
  const meshes=[];
  // Merge each rigid assembly once. Its origin is also the physics pivot.
  function piece(name,x,y,z,...parts) {
    const geometry=parts.length===1 ? parts[0] : mergeGeometries(parts);
    geometry.computeBoundingBox();
    const center=geometry.boundingBox.getCenter(new THREE.Vector3());
    geometry.translate(-center.x,-center.y,-center.z);
    const mesh=new THREE.Mesh(geometry);
    mesh.name=name;
    mesh.position.set(x,y,z).add(center);
    meshes.push(mesh);
  }

  piece('Wall_02',4.12,1.65,.24,board(0,0,0,.15,3.3,5.36));
  piece('Easel',2.28,0,-2.16,
    board(0,1.11,0,.064,2.22,.065),board(0,.82,.1,1,.065,.26),
    board(0,1.88,.085,.33,.06,.19),board(0,.29,0,.68,.054,.04),
    ...[-1,1].map(s=>board(s*.22,.91,0,.065,1.84,.07,s*.186)));
  piece('Radiator',-.63,0,-2.19,
    ...Array.from({length:12},(_,i)=>board((i-5.5)*.095,.38,0,.065,.61,.12)),
    ...[.17,.58].map(y=>board(0,y,0,1.22,.058,.068)),...legs(.43,.042,.1,.027));

  piece('Table_Large',-1.24,0,-.43,
    board(0,.765,0,1.54,.07,.87),board(0,.684,0,1.36,.1,.74),...legs(.63,.32,.69,.059));
  piece('Trolly',-1.27,0,1.16,
    ...[.13,.42,.714].map(y=>board(0,y,0,.98,.046,.53)),
    ...legs(.44,.219,.72,.027),board(0,.695,-.245,.97,.083,.035));
  for (let i=0;i<8;i++) {
    const h=.125+(i%3)*.035;
    piece('Bottle_0'+(i+1),-1.57+(i%4)*.19,.74,1.06+Math.floor(i/4)*.18,
      turned(0,h/2,0,.042,.052,h),turned(0,h+.016,0,.025,.042,.032),
      turned(0,h+.048,0,.024,.024,.037));
  }
  piece('Stepladder',.17,0,.35,
    board(0,.56,0,.47,.045,.36),board(0,.29,.12,.41,.035,.23),...legs(.18,.13,.54,.028));

  piece('Drawers',-3.72,0,1.69,
    board(0,.78,0,.53,.06,.87),board(-.21,.43,0,.035,.67,.78),
    board(0,.14,0,.49,.05,.79),...legs(.18,.34,.77,.033));
  for (let i=0;i<3;i++) {
    piece('Storage_0'+(i+1),-3.685,.655-i*.193,1.69,
      board(0,0,0,.414,.166,.68),oval(.23,0,0,.039,.031,.067));
  }
  piece('Shelves',3.65,0,-1.23,
    ...[.1,.5,.9,1.31,1.74,2.16].map(y=>board(0,y,0,.59,.048,1.05)),
    ...legs(.255,.47,2.18,.036),board(.266,1.12,0,.032,2.09,1));
  piece('Plant_Pot',3.56,1.34,-.99,
    turned(0,.093,0,.108,.073,.186),turned(0,.188,0,.119,.119,.043),
    oval(0,.27,0,.064,.106,.067),oval(0,.233,.07,.044,.069,.061));

  piece('Armchair',2.79,0,.63,
    ...legs(.32,.357,.29,.056),board(0,.315,0,.81,.16,.92),
    oval(-.07,.493,0,.43,.126,.435),board(.335,.85,0,.149,1.07,.89,-.12),
    oval(.29,.991,0,.142,.5,.45),
    ...[-.42,.42].flatMap(z=>[board(-.04,.552,z,.736,.355,.114),oval(-.031,.733,z,.418,.087,.089)]));

  for (const [name,bulb,x,z] of [['Lamp_01001','Bulb_01',-2.09,-1.93],['Lamp_02','Bulb_02',-2.77,1.28]]) {
    piece(name,x,0,z,turned(0,.026,0,.158,.185,.052),turned(0,.808,0,.014,.021,1.54),
      turned(0,1.54,0,.116,.22,.24),oval(0,1.69,0,.036,.048,.036));
    piece(bulb,x,1.405,z,oval(0,0,0,.075,.078,.075));
  }
  piece('Lamp_03',3.536,1.34,-1.51,
    turned(0,.013,0,.097,.097,.026),turned(0,.152,0,.016,.018,.29),
    turned(0,.283,0,.063,.151,.183));
  return meshes;
}
