import * as THREE from 'three';
import {createFurniture} from './furniture.js';
import {createRoomPhysics} from './physics.js';
import {studioArtworks} from './data.js';
import {artworkCrop, photoBounds} from './artwork-crop.js';
import {createWindowView} from './window-view.js';
import {buildAtelier, furnitureFinish, hangCollection} from './atelier.js';
import {createValley} from './alazani.js';

const mix=THREE.MathUtils.lerp;
const clamp=THREE.MathUtils.clamp;
const ease=t=>t*t*(3-2*t);
const frameBlend=(factor,delta)=>1-Math.pow(1-factor,delta*60);
const restAngle=.001;
const dragThreshold=6;
const staticNames=new Set(['Wall_02','Radiator','Easel']);
const dynamicNames=new Set(['Table_Large','Trolly','Drawers','Shelves','Armchair','Stepladder','Lamp_01001','Lamp_02']);
const furnitureDetails={
  Drawers:['Storage_01','Storage_02','Storage_03'],
  Lamp_01001:['Bulb_01'],
  Lamp_02:['Bulb_02'],
  Shelves:['Lamp_03','Plant_Pot'],
};
const paintableNames=new Set(['Radiator','Stepladder','Armchair','Shelves','Table_Large','Drawers','Trolly']);

export class Studio{
  constructor(options){
    this.options=options;
    this.ready=false;
    this.rearranging=false;
    this.gallery=options.gallery??false;
    this.dark=options.dark;
    this.paintingIndex=options.initialPainting??0;
    this.requestedIndex=this.paintingIndex;
    this.textureIndex=0;
    this.mouse=new THREE.Vector2();
    this.smoothMouse=new THREE.Vector2();
    this.pointer=new THREE.Vector2();
    this.raycaster=new THREE.Raycaster();
    this.clickTargets=[];
    this.pairs=[];
    this.tilt={x:0,z:0};
    this.targetTilt={x:0,z:0};
    this.simulating=false;
    this.settlingTime=0;
    this.dragStart=null;
    this.lastTime=0;
    this.modeBlend=0;
    this.scrollProgress=0;
    this.contactProgress=0;
    this.frame=0;
    this.disposed=false;
    this.wrap=document.querySelector('.scene-wrap');
    this.canvas=document.getElementById('studio-canvas');
    this.scene=new THREE.Scene();
    this.scene.background=new THREE.Color(this.dark?0x101010:0xffffff);
    this.camera=new THREE.PerspectiveCamera(40,innerWidth/innerHeight,.05,100);
    this.cameraGroup=new THREE.Group();
    this.cameraGroup.add(this.camera);
    this.scene.add(this.cameraGroup);
    this.roomGroup=new THREE.Group();
    this.scene.add(this.roomGroup);
    this.dynamicGroup=new THREE.Group();
    this.scene.add(this.dynamicGroup);
    this.renderer=new THREE.WebGLRenderer({canvas:this.canvas,antialias:devicePixelRatio<2,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
    this.renderer.setSize(innerWidth,innerHeight);
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.1;
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.physics=createRoomPhysics();
    this.material=new THREE.MeshStandardMaterial({color:this.dark?0x333333:0xffffff,roughness:.7,metalness:.15});
    this.ambient=new THREE.HemisphereLight(0xffe6cc,0xffac89,1.8);
    this.scene.add(this.ambient);
    this.sun=new THREE.DirectionalLight(0xffba70,4);
    this.sun.position.set(-6,3,-3);
    this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(2048,2048);
    Object.assign(this.sun.shadow.camera,{left:-7,right:7,top:6,bottom:-4,far:18});
    this.sun.shadow.normalBias=.025;
    this.sun.shadow.bias=-.0002;
    this.sun.shadow.radius=2;
    this.scene.add(this.sun);
    this.lights=[];
    this.bindEvents();
    this.resize();
    if(!this.gallery)this.updateCamera(1/60);
    this.load();
    this.animate=this.animate.bind(this);
    this.frame=requestAnimationFrame(this.animate);
  }

  loadTexture(index){
    if(this.textureJobs[index])return this.textureJobs[index];
    const art=this.artworks[index];
    this.textureJobs[index]=this.loader.loadAsync(art.image).then(texture=>{
      texture.userData.artwork=art;
      texture.colorSpace=THREE.SRGBColorSpace;
      texture.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());
      const crop=photoBounds(art.id,art.image===art.thumbnail) ?? artworkCrop(art.image);
      if(crop){
        // Three uses bottom-up texture coordinates for these photos.
        texture.offset.set(crop.left,crop.bottom);
        texture.repeat.set(crop.width,crop.height);
      }
      this.textures[index]=texture;
      return texture;
    }).catch(()=>{
      delete this.textureJobs[index];
      return null;
    });
    return this.textureJobs[index];
  }

  async loadCollection(index){
    // Load the main canvas, the easel and the two side paintings as one set.
    const count=this.artworks.length;
    await Promise.all(Array.from({length:Math.min(count,4)},(_,offset)=>
      this.loadTexture((index+offset)%count)));
  }

  async load(){
    const manager=new THREE.LoadingManager();
    manager.onProgress=(_,loaded,total)=>{if(!this.ready)this.options.onProgress(Math.min(.95,loaded/total))};
    this.loader=new THREE.TextureLoader(manager);
    this.artworks=this.options.artworks??studioArtworks;
    this.textures=new Array(this.artworks.length);
    this.textureJobs=[];
    try{
      await this.loadCollection(this.paintingIndex);
      if(!this.textures[this.paintingIndex]){
        this.paintingIndex=this.requestedIndex=this.textures.findIndex(Boolean);
        if(this.paintingIndex>=0)await this.loadCollection(this.paintingIndex);
      }
      const meshes=createFurniture();
      this.valley=createValley();
      this.scene.add(this.valley.sky);
      this.ceiling=buildAtelier(this.roomGroup);
      for(const mesh of meshes){
        mesh.material=furnitureFinish(mesh.name);
        mesh.receiveShadow=true;
        mesh.castShadow=!mesh.name.startsWith('Wall');
        if(staticNames.has(mesh.name))this.roomGroup.add(mesh);
        else if(dynamicNames.has(mesh.name)||mesh.name.startsWith('Bottle'))this.addDynamic(mesh);
        else continue;
        if(paintableNames.has(mesh.name)||mesh.name.startsWith('Bottle')){
          mesh.userData.action='paint';
          this.clickTargets.push(mesh);
        }
        if(mesh.name.startsWith('Lamp')||mesh.name.startsWith('Bulb'))this.addLamp(mesh);
      }
      // Shelf decor, drawer fronts and bulbs travel with their furniture.
      for(const {mesh,wrapper} of this.pairs){
        const children=furnitureDetails[mesh.name]||[];
        wrapper.updateMatrixWorld(true);
        for(const name of children){
          const child=meshes.find(mesh=>mesh.name===name);
          if(child){
            wrapper.attach(child);
            if(name.startsWith('Bulb'))child.material=new THREE.MeshBasicMaterial({color:0xfff4ce,toneMapped:false});
            if(name==='Lamp_03')this.addLamp(child);
          }
        }
      }
      if(this.paintingIndex>=0)this.addPainting();
      else document.getElementById('change-painting').hidden=true;
      this.ready=true;
      this.applyTheme(true);
      this.options.onProgress(1);
      this.options.onReady();
    }catch(error){this.options.onError(error)}
  }

  addDynamic(mesh){
    const size=mesh.geometry.boundingBox.getSize(new THREE.Vector3());
    const position=mesh.position.clone();
    const wrapper=new THREE.Group();
    wrapper.position.copy(position);
    mesh.position.set(0,0,0);
    wrapper.add(mesh);
    this.dynamicGroup.add(wrapper);
    const body=this.physics.addObject({
      position:position.toArray(),
      halfExtents:[Math.max(.025,size.x/2),Math.max(.025,size.y/2),Math.max(.025,size.z/2)],
      center:[0,0,0],
      mass:mesh.name.startsWith('Bottle')?.08:1,
    });
    this.pairs.push({wrapper,mesh,body,position});
  }

  addLamp(mesh){
    const light=new THREE.PointLight(0xffedca,.5,2.8,2);
    light.position.set(0,mesh.name==='Lamp_03'?.02:.49,0);
    mesh.add(light);
    mesh.userData.action='lamp';
    mesh.userData.light=light;
    this.clickTargets.push(mesh);
    this.lights.push(light);
  }

  addPainting(){
    const geometry=new THREE.BoxGeometry(.05,1.4,1.4);
    this.paintingMaterial=new THREE.MeshBasicMaterial({toneMapped:false,map:this.textures[this.paintingIndex]});
    // BoxGeometry's +X face is the only painted surface.
    const materials=Array(6).fill(this.material);
    materials[0]=this.paintingMaterial;
    this.painting=new THREE.Mesh(geometry,materials);
    this.painting.position.set(-3.99,1.28,.069);
    this.painting.castShadow=true;
    this.painting.receiveShadow=true;
    this.updateCollection=hangCollection(this.roomGroup,this.textures);
    this.fitPainting();
    this.painting.userData.action='canvas';
    this.roomGroup.add(this.painting);
    this.clickTargets.push(this.painting);
  }

  async changePainting(step=1){
    if(!this.ready||!this.painting)return;
    const count=this.textures.length;
    const request=this.requestedIndex=(this.requestedIndex+step+count)%count;
    for(let i=0;i<count;i++){
      const index=(request+i*step+count)%count;
      await this.loadCollection(index);
      if(request!==this.requestedIndex)return;
      if(!this.textures[index])continue;
      this.paintingIndex=this.requestedIndex=index;
      this.paintingMaterial.map=this.textures[index];
      this.fitPainting();
      return;
    }
  }

  fitPainting(){
    const {image,repeat}=this.textures[this.paintingIndex];
    const ratio=image.width*repeat.x/(image.height*repeat.y);
    this.painting.scale.set(1,Math.min(1,1/ratio),Math.min(1,ratio));
    this.updateCollection(this.paintingIndex);
    this.options.onPaintingChange?.(this.textures[this.paintingIndex].userData.artwork,this.paintingIndex,this.textures.length);
    const count=this.textures.length;
    void this.loadTexture((this.paintingIndex+count-1)%count);
    void this.loadTexture((this.paintingIndex+4)%count);
  }

  async paint(mesh){
    if(!this.textures.length)return;
    this.textureIndex=(this.textureIndex+1)%this.textures.length;
    const index=mesh.userData.paintIndex=this.textureIndex;
    const map=await this.loadTexture(index);
    if(!map||mesh.userData.paintIndex!==index)return;
    if(mesh.material!==this.material)mesh.material.dispose();
    mesh.material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.7,metalness:.05,map});
  }

  setDark(dark){this.dark=dark;this.applyTheme()}
  applyTheme(immediate=false){
    if(!this.material)return;
    this.targetColor=new THREE.Color(this.dark?.08:1,this.dark?.08:1,this.dark?.08:1);
    this.targetBackground=new THREE.Color(this.dark?0x101e47:0x1d4564);
    if(immediate){
      this.material.color.copy(this.targetColor);
      this.scene.background.copy(this.targetBackground);
      this.night=this.dark?1:0;
    }
    this.ambient.color.set(this.dark?0x829dda:0xffe6cc);
    this.ambient.groundColor.set(this.dark?0x9b5761:0xffac89);
    this.ambient.intensity=this.dark?1.06:2.33;
    this.sun.color.set(this.dark?0x819fff:0xffba70);
    this.sun.intensity=this.dark?.85:4;
    for(const light of this.lights)light.intensity=this.dark?1.5:.38;
  }
  showCursor(hit){
    this.canvas.style.cursor='pointer';
    if(hit.object===this.painting && this.textures.length>1){
      this.wrap.dataset.direction=hit.uv.x<.5?'left':'right';
      this.wrap.style.setProperty('--pointer-x',this.cursorX+'px');
      this.wrap.style.setProperty('--pointer-y',this.cursorY+'px');
    }else delete this.wrap.dataset.direction;
  }

  hideCursor(){
    this.canvas.style.cursor='';
    delete this.wrap.dataset.direction;
  }

  setGallery(open){
    this.gallery=open;
    this.wrap.style.opacity=open?'0':'1';
    this.hideCursor();
  }

  showWindowLandscape(onRevealed){
    if(!this.ready)return;
    if(!this.windowView){
      this.windowView=createWindowView(this.dark);
      this.roomGroup.add(this.windowView.mesh);
    }
    this.windowView?.show(Boolean(onRevealed)&&!this.options.reducedMotion,onRevealed);
  }

  hideWindowLandscape(){
    this.windowView?.hide();
  }

  setRearrange(active){
    this.rearranging=active;
    this.hideCursor();
    if(!active)this.endDrag();
  }

  endDrag(){
    const drag=this.dragStart;
    this.dragStart=null;
    this.targetTilt.x=this.targetTilt.z=0;
    if(drag&&this.canvas.hasPointerCapture(drag.id))this.canvas.releasePointerCapture(drag.id);
    document.body.classList.remove('dragging');
    return drag?.moved;
  }

  reset(){
    this.physics.reset();
    this.simulating=false;
    this.settlingTime=0;
    this.endDrag();
    this.tilt.x=this.tilt.z=0;
    this.roomGroup.rotation.set(0,0,0);
    for(const pair of this.pairs){pair.wrapper.position.copy(pair.position);pair.wrapper.quaternion.set(0,0,0,1)}
  }

  bindEvents(){
    this.onResize=()=>this.resize();
    window.addEventListener('resize',this.onResize);
    window.addEventListener('pointermove',event=>{
      this.mouseActive=event.pointerType==='mouse';
      this.overUi=!!event.target.closest('a,button,input,dialog');
      this.mouse.set(event.clientX/innerWidth*2-1,event.clientY/innerHeight*2-1);
      this.cursorX=event.clientX;
      this.cursorY=event.clientY;
      this.hoverTime=0;
      if(!this.mouseActive||this.overUi)this.hideCursor();
      const drag=this.dragStart;
      if(!drag||drag.id!==event.pointerId)return;
      const dx=event.clientX-drag.x;
      const dy=event.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<dragThreshold)return;
      drag.moved=true;
      this.simulating=true;
      this.targetTilt.x=clamp(dy/innerHeight*1.4,-.6,.6);
      this.targetTilt.z=clamp(-dx/innerWidth*1.2,-.6,.6);
    },{passive:true});
    this.canvas.addEventListener('pointerdown',event=>{
      if(!this.rearranging||event.button!==0||this.dragStart)return;
      this.dragStart={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
      this.canvas.setPointerCapture(event.pointerId);
      document.body.classList.add('dragging');
    });
    window.addEventListener('pointerup',event=>{
      if(this.dragStart&&this.dragStart.id!==event.pointerId)return;
      const moved=this.endDrag();
      if(event.button!==0||moved||this.gallery||event.target.closest('a,button,input,dialog'))return;
      const hit=this.getHit(event.clientX,event.clientY);
      if(hit){
        const mesh=hit.object;
        if(mesh===this.painting)this.changePainting(hit.uv.x<.5?-1:1);
        else if(mesh.userData.action==='lamp'){const light=mesh.userData.light;light.visible=!light.visible}
        else this.paint(mesh);
      }
    });
    const cancelDrag=event=>{if(this.dragStart?.id===event.pointerId)this.endDrag()};
    this.canvas.addEventListener('lostpointercapture',cancelDrag);
    window.addEventListener('pointercancel',cancelDrag);
    document.documentElement.addEventListener('pointerleave',()=>{
      this.mouseActive=false;
      this.hideCursor();
    });
    window.addEventListener('blur',()=>{
      this.mouseActive=false;
      this.hideCursor();
      this.endDrag();
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pause();else this.resume()});
  }

  getHit(x,y){
    if(!this.ready||(!this.rearranging&&window.scrollY>innerHeight*.8))return null;
    this.pointer.set(x/innerWidth*2-1,-y/innerHeight*2+1);
    this.raycaster.setFromCamera(this.pointer,this.camera);
    return this.raycaster.intersectObjects(this.clickTargets,false)[0];
  }

  resize(){
    const aspect=innerWidth/innerHeight;
    this.camera.aspect=aspect;
    this.camera.fov=aspect<4/3?THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(20))/(aspect/(4/3)))):40;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth,innerHeight);
  }

  updateCamera(delta){
    const works=document.getElementById('works');
    const footer=document.getElementById('contact');
    const scroll=window.scrollY;
    const first=clamp(scroll/Math.max(1,works.offsetTop-innerHeight*.2),0,1);
    const last=clamp((scroll-(footer.offsetTop-innerHeight))/Math.max(1,innerHeight),0,1);
    const reduced=this.options.reducedMotion;
    const scrollBlend=reduced?1:frameBlend(.065,delta);
    this.scrollProgress=mix(this.scrollProgress,ease(first),scrollBlend);
    this.contactProgress=mix(this.contactProgress,ease(last),scrollBlend);
    const s=this.scrollProgress;
    // As the visitor reaches the footer, the room becomes an overhead composition.
    const t=this.contactProgress;
    const pose={
      gx:-1.24*t,
      gy:mix(mix(1.3,2.06,s),2.36,t),
      gz:mix(mix(-.29-clamp(this.camera.aspect-1.34,0,.7)*.45,2.13,s),-.34,t),
      yaw:mix(1.56,.78,s)*(1-t),
      pitch:-Math.PI/2*t,
      z:mix(mix(-.82,2.7,s),5,t),
      cx:-.25*s*(1-t),
    };
    this.modeBlend=mix(this.modeBlend,this.rearranging?1:0,reduced?1:frameBlend(.055,delta));
    const b=this.modeBlend;
    this.cameraGroup.position.set(mix(pose.gx,0,b),mix(pose.gy,1.88,b),mix(pose.gz,8.35,b));
    this.cameraGroup.rotation.set(mix(pose.pitch,0,b),mix(pose.yaw,0,b),0,'YXZ');
    this.camera.position.set(0,0,mix(pose.z,0,b));
    this.camera.rotation.set(mix(pose.cx,-.085,b),0,0);
    if(!reduced){
      const parallax=frameBlend(.04,delta);
      if(this.mouseActive)this.smoothMouse.lerp(this.mouse,parallax);
      else this.smoothMouse.multiplyScalar(1-parallax);
      const amount=1-b;
      this.camera.rotation.x-=this.smoothMouse.y*.035*amount;
      this.camera.rotation.y-=this.smoothMouse.x*.035*amount;
      this.camera.position.x-=this.smoothMouse.x*.06*amount;
      this.camera.position.y+=this.smoothMouse.y*.06*amount;
    }
    // Mobile framing keeps the artwork below the welcome text.
    if(innerWidth<650&&scroll<innerHeight){this.camera.position.y+=.18*(1-b);this.camera.rotation.x+=.06*(1-b)}
    this.cameraGroup.updateMatrixWorld(true);
    if(this.ceiling)this.ceiling.visible=t*(1-b)<.1;
  }

  animate(time){
    if(this.disposed)return;
    const delta=this.lastTime?Math.min((time-this.lastTime)/1000,.05):1/60;
    this.lastTime=time;
    if(!this.gallery)this.updateCamera(delta);
    const themeBlend=this.options.reducedMotion?1:frameBlend(.08,delta);
    if(this.targetColor)this.material.color.lerp(this.targetColor,themeBlend);
    if(this.targetBackground)this.scene.background.lerp(this.targetBackground,themeBlend);
    if(this.ready){
      this.night=mix(this.night,this.dark?1:0,themeBlend);
      this.valley.setNight(this.night);
      this.windowView?.setNightAmount(this.night);
    }
    if(this.ready){
      if(this.simulating)this.stepRoom(delta);
      if(!this.hoverTime||time-this.hoverTime>70){
        this.hoverTime=time;
        const cursorBlocked=!this.mouseActive||this.overUi||this.gallery||this.rearranging||
          document.body.classList.contains('gallery-transitioning')||document.querySelector('dialog[open]');
        const hit=cursorBlocked?null:this.getHit((this.mouse.x+1)*innerWidth/2,(this.mouse.y+1)*innerHeight/2);
        if(hit)this.showCursor(hit);
        else this.hideCursor();
      }
    }
    if(!this.gallery){
      this.windowView?.render(this.renderer,this.camera,time,this.options.reducedMotion,!this.rearranging||this.modeBlend>.8);
      this.renderer.render(this.scene,this.camera);
    }
    this.frame=requestAnimationFrame(this.animate);
  }

  stepRoom(delta){
    const blend=frameBlend(.08,delta);
    const {x,z}=this.tilt;
    this.tilt.x=mix(x,this.targetTilt.x,blend);
    this.tilt.z=mix(z,this.targetTilt.z,blend);
    if(!this.dragStart&&Math.abs(this.tilt.x)+Math.abs(this.tilt.z)<restAngle){
      this.tilt.x=this.tilt.z=0;
    }
    if(x!==this.tilt.x||z!==this.tilt.z){
      this.physics.tilt(this.tilt.x,this.tilt.z);
      this.roomGroup.rotation.set(this.tilt.x,0,this.tilt.z);
    }
    this.physics.step(delta);
    for(const {wrapper,body} of this.pairs){
      wrapper.position.copy(body.position);
      wrapper.quaternion.copy(body.quaternion);
    }
    const settled=!this.dragStart&&this.tilt.x===0&&this.tilt.z===0&&this.physics.atRest();
    // Bodies in gentle contact may keep waking each other after visibly settling.
    this.settlingTime=settled?this.settlingTime+delta:0;
    if(this.settlingTime>.3)this.simulating=false;
  }
  pause(){
    cancelAnimationFrame(this.frame);
    this.frame=0;
    this.lastTime=0;
    this.mouseActive=false;
    this.hideCursor();
  }
  resume(){if(!this.frame&&!this.disposed)this.frame=requestAnimationFrame(this.animate)}
}
