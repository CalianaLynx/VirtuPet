/* =====================================================================
   11b. WEATHER: a tropical day like Indonesia's. Simulated from the local
        clock and month, so no location, no permission, no outside service
   ===================================================================== */
const sky = { rain: 0, cloud: 0, storm: false, flash: 0, bolt: 0, boom: -1, wasRain: false, force: null }; // force: { rain, cloud, storm } overrides, for tests
/* the clock said rain: tell the dog, the lights and the ears */
function weatherTick(dt) {
  const w = sky.force || (S.scale === 'sandbox' ? skyAt(Date.now()) : skyAt(clockNow())), k = 1 - Math.exp(-dt * 1.2); sky.rain += (w.rain - sky.rain) * k; sky.cloud += (w.cloud - sky.cloud) * k; sky.storm = w.storm; Sound.rain(sky.rain);
  const wet = sky.rain > .35; if (wet !== sky.wasRain) { sky.wasRain = wet; if (homed && !S.asleep) act(wet ? 'rainStart' : 'rainEnd', wet ? DO.rainStart : DO.rainEnd, 2); }
  if (wet && sky.storm && (sky.bolt -= dt) < 0) { sky.bolt = rand(18, 45); sky.flash = 1; sky.boom = rand(1.2, 2.6); }
  if (sky.boom > 0 && (sky.boom -= dt) <= 0) { Sound.thunder(); if (homed) thunderstruck(); }
}
/* some dogs mind thunder a lot and some not at all. Fixed for each dog from its birth moment */
const nervous = () => seeded(S.born % 86413, 9);
function thunderstruck() { const n = nervous(); if (S.asleep && n < .55) return; if (brain.pr < 3 && brain.id !== 'thunder') act('thunder', DO.thunder, 2, n); }

/* ---- what rain looks like: slanted strokes that fall past the camera's view, and rings on the ground ---- */
let rainM = null, ringM = null; const RAINU = { uT: WIND, uAmt: { value: 0 }, uC: { value: new THREE.Vector3() }, uL: { value: new THREE.Color() } };
function makeRain() {
  const quad = n => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rng(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; return g; };
  const mat = (v, f) => new THREE.ShaderMaterial({ uniforms: RAINU, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aS; uniform float uT,uAmt; uniform vec3 uC; varying vec2 vP; varying float vA;\n' + v, fragmentShader: 'uniform vec3 uL; varying vec2 vP; varying float vA;\n' + f });
  rainM = new THREE.Mesh(quad(mobile ? 230 : 340), mat(`void main(){ float sp=5.5+aS.w*2.; vec3 c=vec3((aS.x-.5)*8.,0.,(aS.z-.5)*8.)+uC; float y=4.6*fract(aS.y-uT*sp/4.6); vec4 a=viewMatrix*vec4(c.x+(4.6-y)*.10,y,c.z,1.), b=viewMatrix*vec4(c.x+(4.6-y)*.10-.024,y+.24,c.z,1.); vec4 q=mix(a,b,position.y); q.x+=position.x*.0052; vP=vec2(position.x,position.y); vA=step(aS.w,uAmt)*.62*smoothstep(.6,1.4,-q.z); gl_Position=projectionMatrix*q; }`, 'void main(){ gl_FragColor=vec4(uL,vA*(1.-vP.y*.7)); if(gl_FragColor.a<.01) discard; }'));
  ringM = new THREE.Mesh(quad(mobile ? 46 : 70), mat(`void main(){ float ph=fract(uT*1.5+aS.w), id=floor(uT*1.5+aS.w); vec2 r=fract(aS.xy+vec2(.37,.61)*id)*2.-1.; r*=${(MEADOW + .3).toFixed(2)}*.72; vec3 p=vec3(r.x+position.x*.06*ph,.012,r.y+(position.y*2.-1.)*.06*ph); vP=vec2(position.x,position.y*2.-1.); vA=step(aS.z,uAmt)*(1.-ph)*.8; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, 'void main(){ float d=length(vP); gl_FragColor=vec4(uL,vA*smoothstep(.62,.74,d)*(1.-smoothstep(.92,1.,d))); if(gl_FragColor.a<.01) discard; }'));
  for (const m of [rainM, ringM]) { m.frustumCulled = false; m.renderOrder = 8; m.visible = false; scene.add(m); }
}
const GRASS = C('#8fd07a').clone(), WET = C('#74b873').clone();
function paintSky(dt) {
  if (!rainM) return; const on = sky.rain > .02; rainM.visible = ringM.visible = on; RAINU.uAmt.value = sky.rain; RAINU.uC.value.set(ctl.target.x, 0, ctl.target.z); RAINU.uL.value.set('#8fa6d8').lerp(C('#eef7ff'), SKY.uDay.value * .8 + .2);
  SKY.uCloud.value = sky.cloud; sky.flash = Math.max(0, sky.flash - dt * 1.6); SKY.uFlash.value = sky.flash * .5; // one soft flash, never a strobe
  prop.ground.material.color.copy(GRASS).lerp(WET, Math.min(1, sky.rain * 1.4));
}
