import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRoomPhysics} from '../dist/physics.js';
import {createFurniture} from '../dist/furniture.js';

const root=fileURLToPath(new URL('../dist/',import.meta.url));
async function walk(directory){
  const files=[];
  for(const item of await readdir(directory,{withFileTypes:true})){
    const full=path.join(directory,item.name);
    if(item.isDirectory())files.push(...await walk(full));else files.push(full);
  }
  return files;
}
const files=await walk(root);
for(const file of files){
  assert((await stat(file)).size>0,`Empty asset: ${file}`);
  if(file.endsWith('.js')){
    const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    const source=await readFile(file,'utf8');
    for(const match of source.matchAll(/(?:from\s*|import\s*\()(['"])(\.[^'"\n]+)\1/g)){
      assert(files.includes(path.resolve(path.dirname(file),match[2])),`Missing import in ${file}: ${match[2]}`);
    }
  }
}
const html=await readFile(path.join(root,'index.html'),'utf8');
const galleryHtml=await readFile(path.join(root,'gallery/index.html'),'utf8');
assert.equal(html,galleryHtml,'Keep gallery entry point in sync with index.html.');
const css=await readFile(path.join(root,'styles.css'),'utf8');
for(const source of [html,css]){
  for(const match of source.matchAll(/(?:src=|href=|url\()(['"])(\/[^'"?#]*)\1/g)){
    if(match[2]==='/')continue;
    const target=path.join(root,match[2]);
    assert(files.includes(target)||files.includes(path.join(target,'index.html')),`Missing local resource: ${match[2]}`);
  }
}
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'Duplicate HTML IDs.');
const app=await readFile(path.join(root,'app.js'),'utf8');
for(const match of app.matchAll(/\$\(['"]#([a-z][\w-]*)['"]\)/g))assert(ids.includes(match[1]),`Missing required element: ${match[1]}`);
const {artist,artworks,featuredArtworks,exhibitions}=await import('../dist/data.js');
for(const art of artworks){
  assert(files.includes(path.join(root,art.image)),`Missing painting: ${art.title}`);
  assert(files.includes(path.join(root,art.thumbnail)),`Missing thumbnail: ${art.title}`);
  assert(art.source.startsWith('https://www.deliba-art.com/img/'),`Unexpected artwork source: ${art.title}`);
  assert(!('price' in art)&&!('width' in art)&&!('available' in art),'Do not carry over unverified artwork details.');
}
assert.equal(artist.name,'Gella Deliba');
assert.equal(artworks.length,25);
assert.equal(featuredArtworks.length,6);
assert.equal(exhibitions.length,3);
for(const source of [html,css,app])assert(!/David Lee|DAVID|davidleeartist|daveleeart/.test(source),'Old artist branding remains.');
const physics=createRoomPhysics();
const body=physics.addObject({position:[0,2,0],halfExtents:[.2,.2,.2]});
for(let i=0;i<360;i++)physics.step(1/60);
assert(body.position.y>.18&&body.position.y<.23,`Object did not settle on floor: ${body.position.y}`);
physics.tilt(0,.3);
for(let i=0;i<180;i++)physics.step(1/60);
assert(Number.isFinite(body.position.x)&&Math.abs(body.position.x)<6,'Tilt produced unstable physics.');
physics.reset();
assert.deepEqual(body.position.toArray(),[0,2,0]);
assert.equal(body.velocity.length(),0);
assert.equal(body.angularVelocity.length(),0);
assert.deepEqual(body.quaternion.toArray(),[0,0,0,1]);
const furniture=createFurniture();
const cart=furniture.find(mesh=>mesh.name==='Trolly');
const shelfTop=cart.position.y+cart.geometry.boundingBox.max.y;
const names=new Set(furniture.map(mesh=>mesh.name));
assert.equal(names.size,furniture.length);
for(const name of ['Armchair','Table_Large','Lamp_02','Easel','Shelves','Drawers','Trolly','Stepladder']){
  assert(names.has(name),name);
}
for(const mesh of furniture){
  const {min,max}=mesh.geometry.boundingBox;
  for(const axis of ['x','y','z']){
    assert(max[axis]>min[axis] && Math.abs(max[axis]+min[axis])<.0001,mesh.name);
  }
  assert(mesh.position.y+min.y>-.005,mesh.name+' is below the floor');
  if(mesh.name.startsWith('Bottle')){
    assert(Math.abs(mesh.position.y+min.y-shelfTop)<.005,mesh.name+' must rest on the top shelf');
  }
}
console.log(`PASS: ${files.length} files; scripts, local assets, ${artworks.length} artworks, room physics and reset, ${furniture.length} procedural objects.`);
