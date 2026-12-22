"use strict";

// Render in camera space so gyro, pointer motion and the telescope share one
// listener. All outputs go through the existing ambience, music and FX buses.
function makeAcoustics({T, ac, cam, ambience, air, noiseBuffer, voice, burst}) {
  const soundSpeed = 343;
  const inv = new T.Quaternion(), pos = new T.Vector3(), toEar = new T.Vector3();
  const smooth = (parameter, value, at, tau=.055) => parameter.setTargetAtTime(value, at, tau);
  const reflections = [];
  function emitter(bus, distance) {
    const ear = ac.createPanner();
    ear.panningModel = "HRTF";
    ear.distanceModel = "inverse";
    ear.refDistance = distance;
    ear.rolloffFactor = .85;
    ear.connect(bus);
    return ear;
  }
  function locate(ear, location, now) {
    pos.copy(location).sub(cam.position).applyQuaternion(inv);
    if (!ear.positionX) return ear.setPosition(pos.x, pos.y, pos.z);
    smooth(ear.positionX, pos.x, now, .027);
    smooth(ear.positionY, pos.y, now, .027);
    smooth(ear.positionZ, pos.z, now, .027);
  }
  function bed(bus, kind, hz, q, offset, rate=1) {
    const src=ac.createBufferSource(), filter=ac.createBiquadFilter(), gain=ac.createGain();
    src.buffer=noiseBuffer; src.loop=true; src.playbackRate.value=rate;
    filter.type=kind; filter.frequency.value=hz; filter.Q.value=q;
    gain.gain.value=0;
    src.connect(filter).connect(gain).connect(bus);
    src.start(0,offset);
    return {gain:gain.gain, hz:filter.frequency};
  }
  function motor(bus, frequency, waveform) {
    const osc=ac.createOscillator(), gain=ac.createGain();
    osc.type=waveform;
    osc.frequency.value=frequency;
    gain.gain.value=0;
    osc.connect(gain).connect(bus);
    osc.start();
    return {gain:gain.gain,hz:osc.frequency};
  }
  const train=emitter(ambience,18), mast=emitter(ambience,13);
  const rollers=bed(train,"lowpass",540,.63,4.1,.92);
  const wake=bed(train,"bandpass",1330,.89,1.4,1.17);
  const traction=motor(train,92.5,"triangle"), inverter=motor(train,370,"sine");
  const corona=bed(mast,"bandpass",2600,1.9,2.5);
  const mains=motor(mast,92.5,"sine");
  const shower=[-.82,.83].map((side,i)=>{
    const pan=ac.createStereoPanner();
    pan.pan.value=side;
    pan.connect(ambience);
    return bed(pan,"bandpass",3600,1.25,.77+4.3*i,.84+.25*i);
  });

  // Build a stereo rain bed once. Scattered impulses excite water cavities
  // of different radii. Each transient has its own attack, decay and pitch.
  const samples=ac.sampleRate, duration=11;
  const drops=ac.createBuffer(2,samples*duration,samples);
  for (let side=0;side<2;side++) {
    const data=drops.getChannelData(side);
    for(let j=0;j<1400;j++){
      const index=Math.floor((data.length-samples*.11)*Math.random());
      const size=Math.random()**4, hz=(1600+Math.random()*3900)/(1+size);
      const length=samples*(.009+.039*size);
      for(let i=0;i<length;i++){
        const x=i/length;
        const env=(.032+.144*size)*Math.exp(-x*6)*(1-Math.exp(-x*66));
        data[index+i]+=env*(Math.random()-.5+.48*Math.sin(6.283185*hz*i/samples*(1+.66*x)));
      }
    }
  }
  const rain=ac.createBufferSource(), rainfall=ac.createGain();
  rainfall.gain.value=0;
  rain.buffer=drops; rain.loop=true;
  rain.connect(rainfall).connect(ambience);rain.start();

  function thunder(point, manual) {
    const now=ac.currentTime, range=Math.max(1,point.distanceTo(cam.position));
    const delay=range/soundSpeed, scale=manual?1:.81;
    const bus=manual?air:ambience;
    const ear=emitter(bus,46);
    inv.copy(cam.quaternion).invert();
    locate(ear,point,now);
    reflections.push({ear, point:point.clone(), end:now+delay+6});
    // High frequencies are lost sooner than the pressure wave.
    const cutoff=4200*Math.exp(-.012*range);
    burst(ear,"lowpass",cutoff,184,.71,.51*scale,0,delay,.004);
    burst(ear,"bandpass",cutoff*.72,280,.31,.26*scale,0,delay+.093,.005);
    burst(ear,"lowpass",580,82,2.92,.98*scale,0,delay+.021,.034);
    voice(ear,93,2.53,.109*scale,0,delay+.032,.044,32,"triangle");
    // Image sources in the two canyon walls. Track the listener through
    // the rolling tail instead of baking in the pan at strike time.
    for(const side of [-1,1]){
      const axis=new T.Vector3(Math.cos(Stormfront.bearing),0,Math.sin(Stormfront.bearing));
      const normalDistance=side*33-axis.dot(toEar.copy(point).sub(cam.position));
      const bounce=point.clone().addScaledVector(axis,2*normalDistance);
      const lag=bounce.distanceTo(cam.position)/soundSpeed;
      const wall=emitter(bus,63);
      locate(wall,bounce,now);
      reflections.push({ear:wall,point:bounce,end:now+lag+7.6});
      for(let j=0;j<3;j++){
        const offset=lag+.1+j*.74+Math.random()*.17;
        burst(wall,"lowpass",335-j*63,44,4.9,.74*scale/(1+j*.31),0,offset,.12+.102*j);
      }
    }
  }
  function update(now,t,weather,trainState,flash){
    inv.copy(cam.quaternion).invert();
    for(let i=reflections.length-1;i>=0;i--){
      const o=reflections[i];
      if(now>o.end){o.ear.disconnect();reflections.splice(i,1)}
      else locate(o.ear,o.point,now);
    }
    const rainLevel=weather*(.82+.16*Math.sin(t*.63));
    smooth(rainfall.gain,.74*rainLevel,now,.26);
    shower.forEach((layer,i)=>{
      smooth(layer.gain,.086*rainLevel,now,.14);
      smooth(layer.hz,2800+640*Math.sin(.49*t+i*1.9),now,.16);
    });
    let pass=0, shift=1;
    if(trainState){
      const {trainPoint,mastPoint,tangent,strength,speed}=trainState;
      locate(train,trainPoint,now);locate(mast,mastPoint,now);
      const radial=tangent.dot(toEar.copy(cam.position).sub(trainPoint).normalize())*speed;
      shift=soundSpeed/(soundSpeed-radial);
      pass=strength*weather;
    }
    smooth(traction.hz,92.5*shift,now);
    smooth(inverter.hz,370*shift,now);
    smooth(rollers.hz,580*shift,now);
    smooth(rollers.gain,pass*.32,now);
    smooth(wake.gain,pass*.096,now);
    smooth(traction.gain,pass*.064,now);
    smooth(inverter.gain,pass*.011,now);
    smooth(corona.gain,weather*(.018+flash*.113),now);
    smooth(mains.gain,weather*(.018+.012*flash),now);
  }
  return {update,thunder};
}
