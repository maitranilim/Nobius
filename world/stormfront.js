"use strict";

// Coordinates in the basin are measured in metres from the Stormfront stop.
// Looking down -Z sees the discharge corridor between the two banks.
const Stormfront = (() => {
  const x0 = 36, z0 = 16, bearing = 2.06, sea = 4.16;
  const sx = Math.sin(bearing), cx = Math.cos(bearing);
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => (x = clamp(x), x*x*(3-2*x));
  function basin(x, z) {
    const u = (x-x0)*cx + (z-z0)*sx;
    const d = (x-x0)*sx - (z-z0)*cx;
    return ease((d+12)/10)*
      ease((105-d)/25)*ease((21+.53*Math.max(d,0)-Math.abs(u))/10);
  }
  function floorHeight(x, z, h, n) {
    const k = basin(x, z);
    if (!k) return h;
    const u = (x-x0)*cx + (z-z0)*sx;
    const d = (x-x0)*sx - (z-z0)*cx;
    const channel = Math.abs(u - 1.7*Math.sin(.41*d) - .8*Math.cos(.83*d));
    const shelf = ease((channel-.6)/2.4);
    const noise = .34*(n(.62*x, .62*z)-.5) + .14*(n(1.5*x, 1.5*z)-.5);
    return h + k*(sea + noise + .16*shelf - .145 - .095*ease(d/18) - h);
  }

  // Interleaved slices. One bilinear lookup interpolates X/Y in two adjacent
  // noise planes. The green channel is exactly the next plane's red channel.
  function volume(T) {
    const bytes = new Uint8Array(256*256*4);
    let seed = 9067;
    for (let i = 0; i < bytes.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      bytes[i] = seed >>> 24;
      bytes[i+3] = 255;
    }
    for (let i=0; i<65536; i++) {
      const x = ((i & 255)+37) & 255, y = ((i >> 8)+17) & 255;
      bytes[4*i+1] = bytes[4*(x+256*y)];
    }
    const tex = new T.DataTexture(bytes,256,256);
    tex.magFilter = tex.minFilter = T.LinearFilter;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.needsUpdate = true;
    return {
      cloudField: {value:tex}, weatherTime: {value:0}, mirrorPass: {value:false},
      sampleCount: {value:22},
    };
  }

  const clouds = `
uniform sampler2D cloudField;
uniform float weatherTime, sampleCount;
uniform bool mirrorPass;
float cell3(vec3 p) {
  vec3 grid=floor(p), w=fract(p);
  w=w*w*(3.-2.*w);
  vec2 tc=(grid.xy+grid.z*vec2(37.,17.)+w.xy+.5)/256.;
  vec2 layers=texture2D(cloudField,tc).rg;
  return mix(layers.x,layers.y,w.z);
}
float cloudMass(vec3 p) {
  return .49*cell3(p)+.27*cell3(p*2.08+14.)+.15*cell3(p*4.17)
       +.065*cell3(p*8.39+4.)+.025*cell3(p*17.2);
}
vec3 supercell(vec3 d) {
  const vec3 axis=normalize(vec3(.78,.439,.51));
  vec3 right=normalize(cross(axis,vec3(0.,1.,0.)));
  vec3 up=cross(right,axis);
  float front=smoothstep(.10,.63,dot(d,axis));
  vec2 plane=vec2(dot(d,right),dot(d,up));
  plane.y=2.33*(plane.y-.145*plane.x);
  plane.x*=.87;
  float r=length(plane);
  float time=weatherTime;
  float flick=discharge*exp(-9.3*distance(d,boltAxis));
  float horizon=1.-smoothstep(-.06,.32,d.y);
  vec3 mist=mix(vec3(.35,.374,.55),vec3(.145,.175,.29),night);
  vec3 nightSky=mix(vec3(.045,.087,.142),vec3(.024,.029,.076),night);
  vec3 base=mix(nightSky,mist,horizon);
  vec3 behind=d*3.2+vec3(time*.026,0.,0.);
  float anvil=cloudMass(behind+1.21*cell3(behind*1.3));
  base*=.48+1.03*anvil;
  if(front<.001) return base+flick*.57;
  // Wind shear, a hollow core, a sloping cloud base and different angular
  // velocities at each depth. Integrate optical depth towards the back wall.
  float swirl=.946*log(.14+r)-time*.032/(.47+r);
  vec2 curl=mat2(cos(swirl),sin(swirl),-sin(swirl),cos(swirl))*plane;
  float fray=cloudMass(vec3(curl*6.,time*.045))-.5;
  // Small eddies tear the illuminated edge into wisps, with finer detail
  // on the front wall. The inner wall spins independently of the anvil.
  vec2 eddy=curl+fray*.045;
  float fractal=cloudMass(vec3(eddy*36.,time*.16))-.5;
  float fine=cell3(vec3(eddy*177.,time*.22))-.5;
  float radius=r+.22*fray+.098*fractal+.015*fine;
  float ridge=radius+.058*fractal+.016*fine;
  float cavity=smoothstep(.24,.423,radius);
  vec3 gap=nightSky*(.38+.65*anvil)+vec3(.145,.217,.32)*cavity;
  vec3 radiance=vec3(0.);
  float through=1.;
  float steps=mirrorPass?7.:sampleCount;
  float start=.27*hash(floor(gl_FragCoord.xy))+.36;
  float wall=exp(-abs(ridge-.405)*14.);
  float scattering=.58+.35*sin(6.*curl.x+1.2*curl.y+fray*5.)+.13*fractal;
  for(int j=0;j<26;j++){
    if(float(j)>=steps || through<.025) break;
    float z=(float(j)+start)/steps;
    float v=.52-z;
    vec2 flow=curl*(1.+v*.4)+vec2(-curl.y,curl.x)*(.41*v+fray*.28);
    vec3 p=vec3(flow*10.3,3.1*z+time*.036);
    p.xy+=fray*.73+vec2(1.2,-.35)*time*.018;
    float band=sin(44.*radius+6.*v+fray*9.+3.*curl.y);
    float body=cloudMass(p)+.102*band+.22*fractal+.041*fine;
    float inner=smoothstep(.352,.466,radius+z*.12+.10*(body-.5));
    float density=(body-.44+.12*inner-.14*v*v*4.)*inner;
    if(density<=.0) continue;
    float opacity=1.-exp(-density*(33./steps));
    vec3 toLight=vec3(-flow*.64,.31);
    float occlusion=.68*cell3(p+toLight)+.32*cell3((p+toLight)*2.08+14.);
    float edges=clamp(.17+3.7*(body-occlusion),.04,1.);
    vec3 ambient=mix(vec3(.034,.065,.117),vec3(.203,.239,.356),edges);
    vec3 silver=mix(vec3(.31,.401,.68),vec3(.68,.87,1.),scattering);
    vec3 lit=ambient*(1.-.33*night)+silver*wall*(.05+1.29*edges)*(.44+z);
    lit+=vec3(.42,.28,.58)*exp(-abs(radius-.75)*10.)*edges*.32;
    lit+=vec3(.59,.64,1.1)*flick*(.41+1.3*edges);
    radiance+=through*opacity*lit;
    through*=1.-opacity;
  }
  vec3 col=radiance+through*gap;
  col+=vec3(.74,.82,1.)*wall*wall*(.269+.59*scattering+.32*fractal)+flick*.42;
  float high=exp(-abs(ridge-.82-.09*sin(curl.y*8.))*21.);
  col+=vec3(.22,.224,.36)*high*(.34+fractal+fray);
  float shear=d.y*.29-time*.063;
  float streaks=fb(vec2((plane.x-shear)*36.,d.y*2.+time*.12));
  float shaft=(1.-smoothstep(.018,.285+.29*fray,d.y))*(.32+.68*streaks);
  col=mix(col,mist*(.75+.72*streaks)+flick*.5,shaft);
  col+=vec3(.29,.02,.144)*horizon*exp(-abs(plane.x-.56)*7.);
  col+=vec3(.016,.13,.22)*horizon*exp(-abs(plane.x+.56)*6.);
  return mix(base,col,front);
}
`;
  // Planar reflected light, broken into capillary waves, expanding impacts
  // and exposed basalt. Height thresholds are shared with the basin mesh.
  const puddles = `
uniform sampler2D flood;
uniform mat4 floodProjection;
uniform float wetMirror,weatherTime;
float impactRings(vec2 p,float t0) {
  vec2 id=floor(p),uv=fract(p)-.5;
  float seed=hash(id);
  uv+=.22*(vec2(seed,hash(id+.7))-.5);
  float age=fract(t0*.94+seed*19.);
  float ring=length(uv)-age*.43;
  return sin(92.*ring)*exp(-abs(ring)*24.)*(1.-age)*(1.-smoothstep(.3,.48,length(uv)));
}
vec3 wetRock(vec3 col,vec3 world,vec3 eye,vec3 normal,float ao,float dist){
  float time=weatherTime;
  vec2 p=world.xz;
  float b=N(p*3.7)+.45*N(p*11.)+.23*N(p*29.);
  float grit=(b-.839)*.083;
  float wet=(1.-smoothstep(4.151,4.195,world.y+grit))*smoothstep(.73,.99,normal.y);
  float drops=impactRings(p*2.3,time*1.5)+impactRings(p*3.61+31.,time*1.7);
  drops*=1.-smoothstep(8.,25.,dist);
  vec2 q=vec2(-.47*p.x+.883*p.y,.883*p.x+.47*p.y);
  float wind=N(q*vec2(2.6,16.)+vec2(.8,-1.9)*time);
  float cap=N(q*vec2(4.,46.)+vec2(-1.,2.3)*time);
  vec2 slope=vec2(cap-.5,wind-.5)+vec2(.56,.95)*drops;
  vec4 proj=floodProjection*vec4(world.x,4.16,world.z,1.);
  vec2 tc=.5+.5*proj.xy/max(.001,proj.w);
  vec2 warp=(slope+vec2(normal.x,normal.z)*.086)*vec2(.003,.024);
  vec2 uv=clamp(tc+warp,.003,.997);
  vec3 reflected=texture2D(flood,uv).rgb;
  if(hdrPass)reflected=pow(max(reflected,vec3(0.)),vec3(.455));
  float fresnel=pow(1.-clamp(-eye.y,0.,1.),3.);
  float valid=wetMirror*step(.001,proj.w)*smoothstep(0.,.035,min(min(tc.x,tc.y),min(1.-tc.x,1.-tc.y)));
  vec3 sheen=mix(vec3(.144,.18,.28),reflected,valid);
  float polish=clamp(.31+fresnel*.585+.095*(cap-.5),.12,.93);
  float spec=pow(max(0.,dot(reflect(eye,normal),normalize(boltAxis+vec3(.0001)))),22.);
  vec3 stone=col*(.36+.46*b)*mix(.42,1.,ao)+sheen*(.076+.34*spec);
  vec3 water=mix(vec3(.035,.064,.112),sheen,polish);
  water+=vec3(.28,.42,.65)*max(.0,drops)*(.28+.16*discharge);
  float band=abs(dot(normalize(eye.xz),normalize(boltAxis.zx+vec2(.0001))*vec2(1.,-1.)));
  float path=discharge*exp(-max(0.,band+.032*slope.x)*94.)*smoothstep(4.,12.,dist);
  water+=vec3(.92,.76,1.34)*path*(.79+wind);
  return mix(stone,water,wet)+vec3(.38,.37,.72)*spec*discharge*.13;
}
`;

  // A shared mesh for all architecture. Parameters are packed per instance
  // so each bank can have hundreds of lit windows without one lamp per window.
  const cityVertex = `
attribute vec4 profile;
varying vec4 kind;
varying vec3 world, face;
varying vec2 st;
void main(){
  kind=profile;
  vec4 pos=modelMatrix*instanceMatrix*vec4(position,1.);
  world=pos.xyz;
  face=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
  vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  st=uv*(abs(normal.x)>.5?size.zy:size.xy);
  gl_Position=projectionMatrix*viewMatrix*pos;
}`;
  const cityFragment = `
varying vec4 kind;
varying vec3 world,face;
varying vec2 st;
uniform float weatherTime,discharge,night;
float office(vec2 p){return fract(sin(dot(mod(p,230.),vec2(12.47,64.38)))*2242.7);}
void main(){
  float time=weatherTime;
  vec3 v=cameraPosition-world;
  float distanceToEye=length(v);
  vec3 refl=reflect(-normalize(v),face);
  float light=.6+.4*dot(face,normalize(vec3(.45,.7,.31)));
  vec3 col=vec3(.062,.081,.142)*light;
  col+=vec3(.045,.073,.109)*max(0.,refl.y)+discharge*light*.26;
  vec2 panels=st*vec2(2.32,2.5)+kind.z;
  vec2 id=floor(panels);
  vec2 f=fract(panels);
  float edge=max(fwidth(panels).x,fwidth(panels).y);
  if(kind.x<.5){
    float a=office(id);
    float floorLight=office(vec2(id.y,kind.z));
    float dim=step(.26,floorLight)*smoothstep(.56,.82,a);
    float glazing=step(.14,f.x)*step(.23,f.y)*step(f.y,.72);
    float blinds=.35+.65*step(.025,abs(f.x-.61));
    float lit=mix(dim*glazing*blinds,.067,smoothstep(.36,1.45,edge));
    col*=.7+.45*floorLight;
    col+=mix(vec3(.35,.59,.82),vec3(1.,.685,.43),step(.19,office(id+4.)))*lit*1.2;
    col+=vec3(.19,.17,.31)*glazing*(1.-a)*.21;
  }else if(kind.x<1.5){
    // Procedural animated panels woven into the building skin.
    vec2 p=st*vec2(.83,.46);
    float thread=sin(p.x*2.1+cos(p.y+time*.53)*3.+kind.z);
    float phase=p.y*3.7+2.4*thread-.85*time;
    float lines=pow(.5+.5*sin(phase*3.),6.);
    float wave=.44+.34*thread+.51*lines;
    vec3 ink=mix(vec3(1.5,.091,.65),vec3(.03,.89,1.31),kind.y);
    col=ink*(wave*.78+.35)+vec3(.65,.42,.5)*lines;
    col*=.87+.13*sin(st.y*31.);
  }else if(kind.x<2.5){
    col=mix(vec3(1.51,.18,.34),vec3(.15,1.25,1.6),kind.y);
    if(kind.w>.5)col*=.16+.84*smoothstep(.42,.9,sin(time*3.+kind.z));
  }else{
    col=kind.x>3.5 ? vec3(1.71,.78,.24) : col*(.72+.16*office(floor(st*5.)));
  }
  float haze=1.-exp(-.0072*distanceToEye);
  vec3 fog=mix(vec3(.275,.295,.436),vec3(.154,.14,.26),night)+discharge*.11;
  gl_FragColor=vec4(mix(col,fog,haze*(kind.x>.5&&kind.x<2.5 ? .51 : .89)),1.);
}`;

  function build({T,scene,stop,alloy,halo,uniforms,group,box,part,drum,black}) {
    const root=group(scene,stop[1],sea,stop[2]);
    root.name="Neon Divide";
    root.rotation.y=-stop[3];
    const {weatherTime,discharge,night}=uniforms;
    let seed=8072;
    function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
    const scratch=new T.Object3D();
    function district(features) {
      const geo=new T.BoxGeometry(), specs=new Float32Array(features.length*4);
      const mat=new T.ShaderMaterial({
        uniforms:{weatherTime,discharge,night},vertexShader:cityVertex,fragmentShader:cityFragment
      });
      const mesh=new T.InstancedMesh(geo,mat,features.length);
      features.forEach(([x,y,z,w,h,d,type=0,hue=0,blink=0],i)=>{
        scratch.position.set(x,y,z);
        scratch.scale.set(w,h,d);
        scratch.updateMatrix();
        mesh.setMatrixAt(i,scratch.matrix);
        specs.set([type,hue,rand()*90,blink],i*4);
      });
      geo.setAttribute("profile",new T.InstancedBufferAttribute(specs,4));
      mesh.computeBoundingSphere();
      root.add(mesh);
    }
    for (const side of [-1,1]) {
      const blocks=[];
      for (let j=0; j<42; j++) {
        const dist=31+rand()*69, a=.325+rand()*.82;
        const x=side*(a*dist+6), z=-dist, w=4+rand()*9, d=4+rand()*7;
        const h=3.6+(a-.27)*(side>0?33:13)*(.42+rand()*.84);
        const hue=rand()<.115?1:0;
        blocks.push([x,(h-4)/2,z,w,h+4,d]);
        blocks.push([x,h+.54,z,w*.63,1.08,d*.74,3]);
        for (let i=0;i<3;i++) {
          const u=x+(rand()-.5)*.5*w, m=1+rand()*5;
          blocks.push([u,h+m*.5+1,z,.101,m,.102,3]);
          blocks.push([u,h+m+1,z,.148,.2,.148,2,0,1]);
        }
        if(j%3!==0) {
          const u=x-side*(w*.5+.055);
          blocks.push([u,h*.68,z,.095,h*.41,d*.82,1,hue]);
          blocks.push([x,h*.36,z,w*1.18,.52,d*1.17,3]);
          blocks.push([x,h*.36-.29,z,w*1.18,.064,d*1.17,2,hue]);
          blocks.push([x,h*.68,z+d*.5+.045,w*.81,h*.41,.081,1,hue]);
        }
      }
      // Gantries and cantilevered terraces step down to the salt flats.
      for(let i=0;i<11;i++){
        const u=side*(24+1.2*i),z=-24-i*6.2,h=2.6+i*.31;
        blocks.push([u,h*.5-1.4,z,7,h+2.8,6.4,0]);
        blocks.push([u,h,z,8,.32,6.8,3]);
        blocks.push([u,h-.19,z,8,.064,6.8,2,i%3===0?1:0]);
      }
      // Setback towers, inset transoms, rooftop marker lights and terraces.
      for(let j=0;j<19;j++){
        const z=-31-4.95*j, x=side*(31+j*.34), h=(side>0?17:8)*Math.exp(-j*.15)+2.7;
        const levels=side>0?3:2;
        for(let i=0;i<levels;i++){
          const u=x+side*i*2.73, y=h*(.87+.22*rand())*(1+i*.19);
          const w=3.8+rand()*2, d=4.7;
          blocks.push([u,y*.5-1,z,w,y+2,d]);
          blocks.push([u-side*.86,y+.22,z,w+1.94,.44,d,3]);
          blocks.push([u-side*.86,y-.13,z,w+2,.074,d,0]);
          for(let k=0;k<6;k++)
            blocks.push([u-side*(w*.5+1.75),y+.52,z-2+k*.77,.09,.082,.15,4]);
          if(i===levels-1){
            const mast=1.82+rand()*4.4;
            if(j<6){
              blocks.push([u,y+1.15,z,w*1.04,2.29,d*.91,3]);
              blocks.push([u-side*w*.53,y+1.13,z,.13,1.76,d*.81,1,j===2?1:0]);
            }
            blocks.push([u,y+mast*.5,z,.16,mast,.188,3],[u,y+mast,z,.17,.19,.17,2,0,1]);
            if(j%3===1)blocks.push([u-side*(w*.5+.08),y*.78,z,.18,y*.32,d*.92,1,0]);
          }
        }
      }
      district(blocks);
    }

        // Wind-scoured shelves follow the curved tidal channel. Individual
    // fractured stones share a draw call and a world-space mineral pattern.
    const shards = new T.DodecahedronGeometry(1,0);
    const points=shards.attributes.position;
    for(let i=0;i<points.count;i++){
      const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
      const k=1+.23*Math.sin(32*x-19*y+40*z);
      points.setXYZ(i,x*k,Math.min(.72,y*k)+.12*x,z*k);
    }
    shards.computeVertexNormals();
    const reef = new T.InstancedMesh(shards,new T.ShaderMaterial({
      uniforms:{weatherTime,discharge,night,cloudField:uniforms.cloudField},
      vertexShader:`varying vec3 pos,local;
      void main(){
        vec4 p=instanceMatrix*vec4(position,1.);
        local=p.xyz;
        pos=(modelMatrix*p).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
      fragmentShader:`varying vec3 pos,local;
      uniform sampler2D cloudField;
      uniform float discharge,night;
      void main(){
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        vec3 v=normalize(cameraPosition-pos);
        vec2 p=pos.xz+pos.y*vec2(.51,.8);
        vec2 grains=texture2D(cloudField,p*.114).rg;
        vec2 pits=texture2D(cloudField,p*.61).rg;
        n=normalize(n+vec3((grains+pits*.5-.75)*.39,0.).xzy);
        vec3 reflected=reflect(-v,n);
        float glint=pow(max(0.,reflected.y),4.)+.26*pow(1.-abs(dot(v,n)),4.);
        float seam=abs(grains.x+.22*pits.y-.58);
        float pale=smoothstep(.73,.95,grains.x*.47+pits.x*.53);
        vec3 stone=vec3(.016,.024,.049)+vec3(.073,.084,.128)*grains.x*pits.y;
        stone+=vec3(.42,.51,.73)*(.19+discharge*.18)*glint*(.52+pits.y);
        stone+=vec3(.38,.5,.68)*pale*max(.1,n.y);
        vec3 neon=mix(vec3(.02,.8,1.),vec3(1.,.06,.42),step(0.,local.x));
        stone+=neon*(.115*glint+.49*(1.-smoothstep(.0,.043,seam))*pale);
        stone+=vec3(.42,.5,.78)*discharge*.115*max(0.,n.y);
        stone*=smoothstep(-.04,.14,local.y)*.76+.24;
        gl_FragColor=vec4(mix(stone,vec3(.29,.31,.47),smoothstep(8.,62.,distance(cameraPosition,pos))*.69),1.);
      }`
    }),1180);
    for(let i=0;i<reef.count;i++){
      const side=(i%2?1:-1), d=4+Math.pow(rand(),1.87)*32;
      const channel=1.7*Math.sin(.41*d)+.8*Math.cos(.83*d);
      const bank=i<111, size=bank ? .23+rand()**2*.89 : .018+rand()**5*.235;
      const x=bank?side*(d*.86+rand()*4.2):channel+side*(.81+rand()**2*d*.83);
      scratch.position.set(x,-size*(bank ? .21 : .13),-d);
      scratch.rotation.set(.15*rand(),6*rand(),(rand()-.5)*.47);
      scratch.scale.set(size*1.37,size*(bank ? .78 : .45),size*.89);
      scratch.updateMatrix();
      reef.setMatrixAt(i,scratch.matrix);
    }
    scratch.rotation.set(0,0,0);
    reef.computeBoundingSphere();
    root.add(reef);

    const steel=alloy(0x475369,.69), pearl=alloy(0xb4c8d2,.57), cable=alloy(0x121625,.15);
    const lit=(color,power)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power)});
    const cyan=lit(0x32eaff,3), amber=lit(0xff923d,2.3), red=lit(0xff1840,3);
    const rod=new T.CylinderGeometry(1,1,1,12);
    const fork=group(root,-12.65,0,-16.2);
    fork.rotation.y=.32;
    const base=group(fork,0,0,0);
    const plate=(m,...args)=>box(base,m,...args);
    const pole=(m,x,y,z,r,h)=>part(base,rod,m,x,y,z,r,h,r);
    function pipe(parent,material,points,radius,segments=48){
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      part(parent,new T.TubeGeometry(curve,segments,radius,10),material,0,0,0);
      return curve;
    }
    // Ceramic footing, ribbed insulators, guard rails and service cables.
    plate(black,0,.2,0,4.15,1.19,3.62);
    plate(steel,0,1.04,0,3.14,1.18,2.57);
    plate(black,0,3.43,0,1.58,5.95,1.49);
    for(let j=0;j<21;j++)plate(steel,0,1.34+j*.208,0,1.84,.064,1.64);
    for(let j=-2;j<=2;j++){
      pole(cable,j*.21,3.32,.931,.092,4.21);
      for(let k=0;k<5;k++)pole(steel,j*.21,1.62+k*.85,.931,.108,.104);
    }
    plate(steel,0,5.72,0,5.54,.32,3.34);
    for(const side of [-1,1]){
      plate(pearl,side*1.28,1.39,0,.63,2.54,2.59).rotation.z=side*.25;
      plate(black,side*.9,3.85,0,.22,3.79,1.99);
      plate(amber,side*1.98,5.51,1.4,.63,.09,.2);
      halo(fork,new T.Vector3(side*1.98,5.47,1.53),0xff7d29,1.24);
      for(let j=0;j<8;j++)pole(steel,-2.63+j*.75,6.21,side*1.54,.028,.87);
      for(const h of [6.16,6.62]){
        plate(steel,0,h,side*1.54,5.4,.046,.046);
        plate(steel,side*2.66,h,0,.046,.046,3.12);
      }
      plate(steel,side*.69,7.09,0,.72,2.7,1.01).rotation.z=-side*.52;
      const X=1.24*side;
      plate(black,X,10.86,0,.64,6.47,.91);
      plate(pearl,X+side*.19,11.26,0,.39,5.68,.98).rotation.z=-side*.022;
      plate(cyan,X-side*.225,10.98,.47,.105,5.64,.065);
      plate(cyan,X-side*.367,10.92,0,.088,5.17,.51);
      for(let j=0;j<15;j++){
        plate(steel,X,8.07+j*.39,.477,.23,.047,.09);
        if(j%3===0)plate(black,X,8.24+j*.39,0,.785,.095,1.061);
      }
      for(let j=0;j<3;j++){
        const h=1.46+.68*j;
        pole(steel,X+side*(j-1)*.23,13.6+h*.5,0,.033,h);
        pole(red,X+side*(j-1)*.23,13.66+h,0,.049,.121);
      }
      pipe(base,cable,[[side*2.1,5.6,1],[side*1.94,4.84,1.1],[side*1.03,3.32,1],[side*.9,2.11,1.14]],.054);
      halo(fork,new T.Vector3(X-side*.32,10.87,.56),0x04beff,3.01);
    }
    for(const side of [-1,1]){
      for(let k=0;k<4;k++){
        pipe(base,cable,[[side*(2.35-.16*k),5.63,.74],[side*(2.44-.21*k),4.68-.16*k,1.1],
          [side*1.79,3.62-.24*k,1.17],[side*.64,4.84,1.03]],.026+k*.009);
        plate(steel,side*(1.81+.27*k),.4,0,.24,.87,3.26);
        plate(amber,side*(1.81+.27*k),.72,1.65,.11,.052,.06);
      }
      for(let j=0;j<4;j++)plate(black,side*(1.23+.13*j),1.31,1.31,.072,2.29,.093).rotation.z=side*.25;
      for(let j=0;j<3;j++){
        plate(steel,side*1.44,9.03+j*1.81,.5,.4,1.55,.092);
        plate(amber,side*1.53,8.38+j*1.81,.56,.055,.053,.042);
      }
      halo(fork,new T.Vector3(side*1.47,16.48,0),0xff062c,.85);
    }
    plate(cyan,0,1.21,1.38,.71,.063,.12);
    for(let i=0;i<4;i++){
      const off=(i-1.5)*.24;
      const curve=pipe(root,black,[[-12.23+off,1.14,-15.51],[-11.13+off,.43,-14.31],
        [-8.94+off,.23,-11.45],[-7.1+off,.19,-10.06],[-5.66+off,.22,-7.1],
        [-6.67+off,.12,-3.6],[-10.4+off,.14,1.51]],.108,80);
      for(let j=0;j<44;j++){
        const p=curve.getPointAt(j/44),tangent=curve.getTangentAt(j/44);
        const cap=part(root,rod,steel,p.x,p.y,p.z,.127,.084,.127);
        cap.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),tangent);
      }
    }
    const wire=group(fork,-2.01,5.98,0);
    part(wire,rod,steel,0,1.69,0,.061,3.4,.061);
    part(wire,drum,pearl,0,3.4,0,.32,.124,.32);

    // The rail and carriages use the very same arc-length parametrisation.
    const path=new T.CatmullRomCurve3([[21,3.3,-98],[16,3.6,-64],[15,3.8,-40],
      [20,4.1,-27],[36,4.7,-16],[57,5.2,-2],[79,6,17]].map(p=>new T.Vector3(...p)));
    const length=path.getLength();
    const beam=new T.BoxGeometry();
    const orient=(o,s,dy)=>{
      const u=clamp(s/length);
      o.position.copy(path.getPointAt(u));o.position.y+=dy;
      const tangent=path.getTangentAt(u);
      o.rotation.y=Math.atan2(tangent.x,tangent.z);
    };
    const count=Math.ceil(length/1.37), step=length/count;
    for(let i=0;i<count;i++){
      const s=(i+.5)*step;
      for(const [m,w,h,dy] of [[steel,1.95,.31,-.23],[cyan,1.98,.035,-.31],[black,2.06,.16,-.045]]){
        orient(part(root,beam,m,0,0,0,w,h,step+.125),s,dy);
      }
      if(i%7===0){
        const p=path.getPointAt(s/length);
        part(root,rod,steel,p.x,p.y*.5-.64,p.z,.34,p.y+1,.34);
        orient(part(root,beam,pearl,0,0,0,1.6,.44,.57),s,-.59);
      }
    }
    // Batch repeated hardware after baking transforms, including the platform.
    function batch(parent){
      parent.updateWorldMatrix(true,true);
      const inv=parent.matrixWorld.clone().invert(), sets=new Map();
      parent.traverse(o=>{
        if(!o.isMesh || o.isInstancedMesh) return;
        const key=o.geometry.id+":"+o.material.id;
        if(!sets.has(key))sets.set(key,[]);
        sets.get(key).push(o);
      });
      for(const list of sets.values()){
        if(list.length<2)continue;
        const mesh=new T.InstancedMesh(list[0].geometry,list[0].material,list.length);
        list.forEach((o,i)=>{
          mesh.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inv,o.matrixWorld));
          o.removeFromParent();
        });
        mesh.computeBoundingSphere();
        parent.add(mesh);
      }
    }
    batch(root);
    const cars=[];
    for(let i=0;i<4;i++){
      const car=group(root,0,0,0);
      box(car,pearl,0,.59,0,1.4,1.04,4.66);
      box(car,black,0,.73,0,1.44,.62,4.32);
      box(car,cyan,0,.3,0,1.46,.059,4.61);
      for(let j=0;j<7;j++)box(car,amber,0,.715,-1.83+j*.595,1.452,.33,.45);
      box(car,black,0,.71,2.27,1.23,.51,.23).rotation.x=-.23;
      box(car,cyan,0,.56,2.409,1.21,.065,.094);
      batch(car);
      cars.push(car);
    }
    // Fine wind-driven spindrift. These volumes are small camera-facing
    // billows with independent lift, expansion and optical depth.
    const mistGeometry=new T.PlaneGeometry(1,1);
    const mistMaterial=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{weatherTime,night,discharge,cloudField:uniforms.cloudField},
      vertexShader:`
        uniform float weatherTime;
        varying vec2 q;
        varying float fade;
        void main(){
          vec3 anchor=instanceMatrix[3].xyz;
          float seed=fract(dot(anchor.xz,vec2(.316,.714)));
          float age=fract(weatherTime*(.081+.039*seed)+seed);
          float radius=instanceMatrix[0].x*(.7+.74*age);
          anchor+=vec3(-age*radius*.89,.1+age*radius*.21,age*.91);
          vec4 center=modelViewMatrix*vec4(anchor,1.);
          center.xy+=position.xy*radius*vec2(1.,.47);
          gl_Position=projectionMatrix*center;
          fade=sin(age*3.14159)*smoothstep(1.,7.,-center.z);
          q=uv;
        }`,
      fragmentShader:`
        uniform sampler2D cloudField;
        uniform float weatherTime,night,discharge;
        varying vec2 q;
        varying float fade;
        void main(){
          vec2 uv=q+vec2(weatherTime*.047,-weatherTime*.029);
          float vapor=texture2D(cloudField,uv*.036).r*.59+texture2D(cloudField,uv*.104).r*.41;
          float edge=1.-smoothstep(.11,.48,length(q-.5));
          vec3 color=mix(vec3(.55,.594,.79),vec3(.32,.34,.53),night)+discharge*.46;
          gl_FragColor=vec4(color,fade*edge*vapor*.196);
        }`
    });
    const spindrift=new T.InstancedMesh(mistGeometry,mistMaterial,68);
    for(let i=0;i<spindrift.count;i++){
      const near=i<12;
      scratch.position.set(near?-11.6+rand()*4:(i%2?1:-1)*(10+rand()*19),
        0,near?-14+rand()*2:-20-rand()*49);
      scratch.scale.setScalar(near?2.6+rand()*2:6+rand()*17);
      scratch.updateMatrix();
      spindrift.setMatrixAt(i,scratch.matrix);
    }
    spindrift.frustumCulled=false;
    root.add(spindrift);
    const trainPoint=new T.Vector3(),mastPoint=new T.Vector3();
    const trainSpeed=10.2;
    const span=length+54;
    function update(dt,soft){
      const k=uniforms.tempest.value;
      root.visible=k>.035;
      if(!root.visible)return;
      weatherTime.value+=dt*(soft ? .22 : 1);
      root.position.y=sea-(1-ease((k-.1)/.86))*47;
      const head=(weatherTime.value*trainSpeed+length*.54)%span-10;
      cars.forEach((car,j)=>{
        const s=head-j*4.86;
        car.visible=s>0 && s<length;
        if(car.visible)orient(car,s,0);
      });
      trainPoint.copy(path.getPointAt(clamp((head-6)/length)));
      trainPoint.y+=.9;
      root.localToWorld(trainPoint);
      mastPoint.set(0,8,0);fork.localToWorld(mastPoint);
      return {
        head,trainPoint,mastPoint,
        strength:ease((head-7)/18)*ease((length-head)/13),
        speed:trainSpeed*(soft ? .22 : 1),
        tangent:path.getTangentAt(clamp((head-6)/length)).applyQuaternion(root.quaternion)
      };
    }
    return {root,update};
  }
  return {volume,clouds,puddles,build,basin,floorHeight,sea,bearing,x0,z0};
})();
