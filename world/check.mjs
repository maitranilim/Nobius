import { readFileSync } from "node:fs";
import { runInNewContext, Script } from "node:vm";
import { strict as assert } from "node:assert";
import { join } from "node:path";

const src = name => readFileSync(new URL(name, import.meta.url), "utf8");
const dir = process.argv[2];
if (!dir) throw Error("Provide the local three@0.160.0 package directory.");
const context = {console};
runInNewContext(readFileSync(join(dir, "build/three.min.js"), "utf8"), context);
const T = context.THREE;
assert.equal(T.REVISION, "160");
const html = src("index.html");
for (const [,name] of html.matchAll(/<script src="\.\/([\w-]+\.js)"/g))
  runInNewContext(src(name), context, {filename:name});
new Script(html.split("<script>").at(-1).split("</script>")[0]);
const S = runInNewContext("Stormfront", context);
const surface = S.volume(T);
const {data} = surface.cloudField.value.image;
for(let i=0; i<65536; i++){
  const j = ((i+37)&255) + 256*(((i>>8)+17)&255);
  assert.equal(data[4*i+1], data[4*j], "Volume noise slice discontinuity");
}
assert.equal(S.basin(36,16),1);
assert.equal(S.floorHeight(0,0,13,()=>.5),13);
const scene = new T.Scene();
function add(parent,obj,x,y,z) {
  obj.position.set(x,y,z);
  parent.add(obj);
  return obj;
}
const group = (parent,...xyz) => add(parent,new T.Group(),...xyz);
function part(parent,geo,mat,x,y,z,w=1,h=1,d=1) {
  const obj=add(parent,new T.Mesh(geo,mat),x,y,z);
  obj.scale.set(w,h,d);
  return obj;
}
const cube = new T.BoxGeometry();
const alloy = color => new T.MeshStandardMaterial({color});
const uniforms = {...surface,night:{value:0},discharge:{value:0},tempest:{value:0}};
const world = S.build({
  T,scene,stop:["Stormfront",36,16,S.bearing],alloy,halo:()=>{},uniforms,group,part,
  box:(p,m,...args)=>part(p,cube,m,...args),drum:new T.CylinderGeometry(),black:alloy(0x111111),
});
assert.equal(world.update(.1,false),undefined);
assert(!world.root.visible);
uniforms.tempest.value=1;
const first=world.update(.1,false);
const initial=first.trainPoint.clone();
const next=world.update(.1,false);
assert(Math.abs(initial.distanceTo(next.trainPoint)-1.02)<.015);
assert(Math.abs(next.tangent.length()-1)<1e-6);
const quiet=world.update(.1,true);
assert(quiet.speed<next.speed);
for(let frame=0;frame<720;frame++){
  const state=world.update(1/30,false);
  assert(state.strength>=0 && state.strength<=1);
  assert(state.trainPoint.toArray().every(Number.isFinite));
}
world.root.updateMatrixWorld(true);
world.root.traverse(node=>{
  assert(node.matrixWorld.elements.every(Number.isFinite));
  if(node.isInstancedMesh) assert(node.instanceMatrix.array.every(Number.isFinite));
});

// An instrumented AudioContext checks direction updates, timing and graph cleanup.
let connected=0;
const events=[];
function param(){return {setTargetAtTime:value=>assert(Number.isFinite(value))}}
function node(){
  return {
    gain:param(), frequency:param(), Q:param(), pan:param(), playbackRate:param(),
    positionX:param(),positionY:param(),positionZ:param(),
    connect(dest){return dest}, disconnect(){connected--}, start(){},
  };
}
const ac={
  currentTime:1,sampleRate:24000,
  createPanner(){connected++;return node()},
  createStereoPanner:node, createGain:node, createOscillator:node,
  createBufferSource:node,createBiquadFilter:node,
  createBuffer:(channels,length)=>({getChannelData:()=>new Float32Array(length)}),
};
const cam=new T.PerspectiveCamera();
const mix=context.makeAcoustics({
  T, ac, cam, ambience:node(),air:node(),noiseBuffer:{},
  burst:(...args)=>events.push(args), voice:()=>{},
});
const baseline=connected;
mix.thunder(new T.Vector3(0,0,-48),true);
assert(Math.abs(events[0][7]-48/343)<1e-6);
assert(events.slice(3).every(event=>event[7]>events[0][7]));
assert.equal(connected,baseline+3);
mix.update(1.2,1.2,1,next,1);
cam.rotateY(Math.PI);
mix.update(12,12,0,undefined,0);
assert.equal(connected,baseline);
console.log("Source, volume, rail, reduced motion and audio timing checks passed.");
