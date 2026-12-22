import * as CANNON from './vendor/cannon-es.js';

// The room is one rigid body, so tilting it moves every collision surface together.
export function createRoomPhysics(){
  const world=new CANNON.World({gravity:new CANNON.Vec3(0,-6,0),allowSleep:true});
  world.broadphase=new CANNON.SAPBroadphase(world);
  world.solver.iterations=15;
  world.defaultContactMaterial.friction=.35;
  world.defaultContactMaterial.restitution=.08;
  const room=new CANNON.Body({mass:0});
  const addWall=(size,position)=>room.addShape(new CANNON.Box(new CANNON.Vec3(...size.map(v=>v/2))),new CANNON.Vec3(...position));
  addWall([10,2,8],[0,-1,0]);
  addWall([10,2,8],[0,4.25,0]);
  addWall([2,5.25,8],[-5.05,1.625,0]);
  addWall([2,5.25,8],[5.05,1.625,0]);
  addWall([10,5.25,2],[0,1.625,-3.35]);
  addWall([10,5.25,2],[0,1.625,3.35]);
  world.addBody(room);
  const objects=[];
  function addObject({position,halfExtents,center=[0,0,0],mass=1}){
    const body=new CANNON.Body({mass,position:new CANNON.Vec3(...position),linearDamping:.2,angularDamping:.35,allowSleep:true,sleepSpeedLimit:.15,sleepTimeLimit:1});
    body.addShape(new CANNON.Box(new CANNON.Vec3(...halfExtents)),new CANNON.Vec3(...center));
    world.addBody(body);
    objects.push({body,position:[...position]});
    return body;
  }
  function reset(){
    room.quaternion.set(0,0,0,1);
    room.aabbNeedsUpdate=true;
    for(const {body,position} of objects){
      body.position.set(...position);
      body.previousPosition.copy(body.position);
      body.interpolatedPosition.copy(body.position);
      body.quaternion.set(0,0,0,1);
      body.previousQuaternion.copy(body.quaternion);
      body.interpolatedQuaternion.copy(body.quaternion);
      body.velocity.setZero();
      body.angularVelocity.setZero();
      body.force.setZero();
      body.torque.setZero();
      body.aabbNeedsUpdate=true;
      body.wakeUp();
    }
  }
  function tilt(x,z){
    room.quaternion.setFromEuler(x,0,z);
    room.aabbNeedsUpdate=true;
    world.broadphase.dirty=true;
    for(const {body} of objects)body.wakeUp();
  }
  function atRest(){
    return objects.every(({body})=>body.velocity.lengthSquared()<.0004&&body.angularVelocity.lengthSquared()<.0009);
  }
  return {world,room,objects,addObject,reset,tilt,atRest,step:delta=>world.step(1/60,Math.min(delta,.05),3)};
}
