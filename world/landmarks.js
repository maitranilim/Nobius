"use strict";

// Components and effects share the transform of the landmark they belong to.
// The landing camera stays free to rotate through the full panorama.
function buildLandmarks({T, scene, stops, height, group, part, box, unit, black, brass, basalt,
  arch, rotor, dish, crystals, garden, spring, clock, night, touch, touchTime, noiseTable}) {
  const {sin,cos,PI}=Math;
  const light=(hex, power=1.8)=>new T.MeshBasicMaterial({color:new T.Color(hex).multiplyScalar(power)});
  const blue=light(0x47eafb), pink=light(0xff3989), gold=light(0xff9b37);
  const pieces=new T.Object3D();
  function repeat(parent,geometry,mat,n,transform){
    const m=new T.InstancedMesh(geometry,mat,n);
    for(let i=0;i<n;i++){
      pieces.position.setScalar(0);
      pieces.scale.setScalar(1);
      pieces.rotation.set(0,0,0);
      transform(pieces,i,i*2*PI/n);
      pieces.updateMatrix();
      m.setMatrixAt(i,pieces.matrix);
    }
    m.computeBoundingSphere();
    parent.add(m);
    return m;
  }
  function dial(parent,r,z,width,count,mat){
    return repeat(parent,unit,mat,count,(o,i,a)=>{
      o.position.set(r*cos(a),r*sin(a),z);
      o.rotation.z=a;
      o.scale.set(i%5 ? width*.52 : width,.021,.035);
    });
  }
  function ring(parent,r,thickness,mat,arc=2*PI){
    return part(parent,new T.TorusGeometry(r,thickness,8,100,arc),mat,0,0,0);
  }
  function landing(index,altitude=0) {
    const [,x,z,angle]=stops[index];
    const o=group(scene,x,height(x,z)+altitude,z);
    o.rotation.y=-angle;
    return o;
  }
  // Amber Shelf. Wind vanes signal the approach of the returning sky rays.
  const amber=landing(0);
  const fins=[];
  for (const side of [-1,1]){
    const foot=group(amber,side*6.5,0,-8.1);
    foot.position.y=height(foot.position.x,foot.position.z)-amber.position.y;
    const rod=new T.CylinderGeometry(.059,.128,3.45,10);
    part(foot,rod,basalt,0,1.57,0);
    box(foot,black,0,.24,0,.52,.64,.55);
    box(foot,gold,0,2.94,0,.15,.21,.15);
    const spindle=group(foot,0,3.38,0);
    fins.push(spindle);
    for(const dir of [-1,1]){
      box(spindle,brass,dir*.46,0,0,.93,.071,.081);
      box(spindle,dir>0?blue:gold,dir*.83,.002,0,.27,.086,.128);
      box(spindle,black,dir*.96,0,.062*dir,.035,.32,.21);
    }
  }
  // A field of narrow amber lamellae bends in the same gusts as the vanes.
  const reeds=repeat(amber,new T.ConeGeometry(.026,1,5),light(0xff9b37),330,(o,i)=>{
    const x=(i%2?1:-1)*(2.3+noiseTable[2021+i]*6.7),z=-1.7-noiseTable[847+i]*7.6;
    const h=.075+.42*noiseTable[9120+i]**3;
    o.position.set(x,height(x,z)-amber.position.y+h*.36,z);
    o.scale.y=h;
    o.rotation.z=.295+.29*sin(i);
  });
  const chime=group(crystals,0,.03,0);
  const resonance=light(0x67eaff);
  const circles=Array.from({length:3},(_,i)=>{
    const m=ring(chime,2.83+.19*i,.014,resonance,PI*(1.1+i*.26));
    m.rotation.x=PI/2;
    return m;
  });
  // Eastern Rim. The broken observatory deck sits below the high landing.
  const deck=landing(3,16);
  const deckPlate=part(deck,new T.CylinderGeometry(4.5,4.19,.38,64),basalt,0,-.19,0);
  deckPlate.receiveShadow=true;
  part(deck,new T.CylinderGeometry(2.46,1.1,21,16),black,0,-10.7,0);
  for(const r of [3.1,4.41])ring(deck,r,.026,r>4?brass:blue).rotation.x=PI/2;
  const compass=group(deck,0,.016,0);
  compass.rotation.x=-PI/2;
  dial(compass,3.42,.01,.42,120,blue);
  for(const side of [-1,1]){
    box(deck,black,side*2.79,.64,-2.65,.34,1.28,.42);
    box(deck,blue,side*2.79,1.31,-2.65,.36,.072,.43);
  }
  // Counter-rotating aperture and articulated contacts at Echo Vault.
  const iris=group(arch,0,0,.16);
  const rotors=[dial(iris,2.17,.07,.153,85,pink), dial(iris,2.24,-.19,.18,54,blue)];
  const teeth=repeat(iris,unit,brass,15,(o,i,a)=>{
    o.position.set(2.34*cos(a),2.34*sin(a),.17);
    o.rotation.z=a+.18;
    o.scale.set(.25,.47,.13);
  });
  // Hot particles depart tangentially from the harvester bearing. Integrate
  // using elapsed time, so the trajectories do not depend on frame rate.
  const sparks=repeat(rotor,unit,gold,93,()=>{});
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sparks.frustumCulled=false;
  sparks.raycast=()=>{};
  const coil=dial(rotor,1.49,.321,.051,47,gold);
  // The two phase arrays turn with the dish instead of facing the camera.
  const receiver=group(dish,0,.75,0);
  receiver.rotation.x=-PI/2;
  const contacts=dial(receiver,2.085,0,.134,80,blue);
  const packets=[0,1,2].map(()=>ring(receiver,1,.019,pink));
  // A spray of droplets follows the selected point on the spring surface.
  const drops=repeat(spring,new T.SphereGeometry(.015,6,5),blue,106,()=>{});
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
  drops.frustumCulled=false;
  drops.raycast=()=>{};
  // High, translucent pollen filaments breathe above the flowers at night.
  const position=[];
  for(let i=0;i<1280;i++)position.push((noiseTable[16400+i]-.5)*16,
    noiseTable[18000+i]*5,(noiseTable[20000+i]-.5)*13);
  const grains=new T.BufferGeometry();
  grains.setAttribute("position",new T.Float32BufferAttribute(position,3));
  const pollen=new T.Points(grains,new T.ShaderMaterial({
    uniforms:{t:clock,night,touch,touchTime},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float t,touchTime,night;
      uniform vec3 touch;
      varying vec3 tint;
      varying float energy;
      void main(){
        float id=fract(position.z*13.14+position.y*3.74);
        float u=fract(.2*position.y+t*(.026+.037*id));
        vec3 p=vec3(position.x+.32*sin(t*.47+id*37.),u*4.73,position.z+.48*cos(t*.32+id*21.));
        float delta=distance(p,touch)-(t-touchTime)*3.6;
        float lift=exp(-delta*delta*2.);
        p.y+=.65*lift;
        vec4 center=modelViewMatrix*vec4(p,1.);
        tint=mix(vec3(.05,1.,.85),vec3(1.,.19,.71),id*id);
        energy=sin(u*3.14159)*(.19+.6*night+lift)*(.62+.38*sin(id*102.+t*2.1));
        gl_Position=projectionMatrix*center;
        gl_PointSize=clamp((14.+24.*lift)/max(.1,-center.z),1.,12.);
      }`,
    fragmentShader:`
      varying vec3 tint;varying float energy;
      void main(){
        vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(tint*1.37,energy*exp(-13.*dot(p,p)));
      }`
  }));
  pollen.raycast=()=>{};
  garden.add(pollen);

  let vaneAngle=0;
  return function animate({t,dt,active,cam,scope,spin,field,callStrength,age,origin,link,soft}){
    const speed=soft ? .22 : 1,slow=t*speed;
    amber.visible=cam.position.distanceToSquared(amber.position)<34*34;
    deck.visible=cam.position.distanceToSquared(deck.position)<39*39;
    if(amber.visible){
      vaneAngle+=dt*(.92+.31*sin(.67*slow)+callStrength*2.44)*speed;
      fins.forEach((o,i)=>o.rotation.y=vaneAngle*(1+i*.23));
      reeds.material.color.setRGB(1.31+callStrength,.43+.14*callStrength,.043);
    }
    compass.rotation.z=scope ? .28 : 0;
    circles.forEach((o,i)=>{
      const moment=Math.max(0,age(1)-.18*i);
      o.position.y=.3+.13*i+moment*1.74*Math.exp(-moment*.31);
      o.rotation.y=i*1.62+slow*(.11+.03*i);
    });
    resonance.color.setRGB(.07,.56+1.92*Math.exp(-age(1)*.58),1.13+.38*sin(t*2.8));
    const step=dt*speed*(field?1.2:.083);
    rotors[0].rotation.z+=step;
    rotors[1].rotation.z-=step*.69;
    teeth.rotation.z+=step*.22;
    const aperture=field ? 1.025 : .964;
    teeth.scale.setScalar(aperture+(teeth.scale.x-aperture)*Math.exp(-dt*4));
    sparks.visible=active===5 && spin>.22 && !soft;
    coil.rotation.z-=dt*spin*.7*speed;
    if(sparks.visible){
      for(let i=0;i<sparks.count;i++){
        const s=(t*.97+noiseTable[121+i])%1;
        const v=1.07+noiseTable[620+i]*2.7;
        pieces.position.set(1.18+v*s,.42+1.57*s-4.91*s*s,.39+s*noiseTable[823+i]);
        pieces.rotation.set(0,0,Math.atan2(1.57-9.82*s,v));
        pieces.scale.set(.078*(1-s),.013,.012).multiplyScalar(Math.min(1,spin*.64));
        pieces.updateMatrix();sparks.setMatrixAt(i,pieces.matrix);
      }
      sparks.instanceMatrix.needsUpdate=true;
    }
    contacts.rotation.z=slow*.22;
    packets.forEach((o,i)=>{
      const u=(link-i*.95)/2.94;
      o.visible=active===6 && u>=0 && u<1;
      if(o.visible){o.position.z=3.6*u; o.scale.setScalar(.01+2.11*sin(PI*u));}
    });
    drops.visible=active===7 && age(7)<1.06 && !soft;
    if(drops.visible){
      for(let i=0;i<drops.count;i++){
        const s=age(7), a=i*2.4, r=(.33+1.91*noiseTable[i+721])*s;
        const h=(1.28+noiseTable[415+i]*3.9)*s-4.905*s*s;
        pieces.position.set(origin.x+r*cos(a),.13+h,-origin.y+r*sin(a));
        pieces.rotation.set(0,0,0);
        pieces.scale.set(1,1.43,1).multiplyScalar(h>0 ? .44+noiseTable[8414+i]:0);
        pieces.updateMatrix();drops.setMatrixAt(i,pieces.matrix);
      }
      drops.instanceMatrix.needsUpdate=true;
    }
    pollen.visible=active===8 && !soft;
  };
}
