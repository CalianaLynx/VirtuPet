/* =====================================================================
   16. MAIN: build the dog, follow it with the camera, run the clock
   ===================================================================== */
let homed = false, stageWas = 0, zoom = 1, fit = 1, saveT = 5, lift = 0, slide = 0, flyT = 8, lightT = 0, sweat = 0; const focusAt = V(0, .4, 0), tgt = V(0, 0, 0);
function wantAge(a) { if (Math.abs(a - ageInYears) > 1e-6) updateAge(a); }
const sideways = () => innerHeight < 480 && innerWidth >= 560; // a phone on its side, not one with its keyboard open
function frame() { const w = innerWidth, h = innerHeight, land = sideways(); renderer.setPixelRatio(pixel); renderer.setSize(w, h); cam.aspect = w / h; cam.setViewOffset(w, h, aside(w) * slide, land ? 0 : h * lerp(.035, w < 700 ? .27 : .035, lift), w, h); cam.updateProjectionMatrix(); return Math.max(1, .70 / cam.aspect); }
/* age, needs and calendar */
function clockwork(dt) {
  const fast = S.scale === 'fast', box = S.scale === 'sandbox', h = dt * (fast ? SIM.fast : 1) / 3600; live(h); S.age = Math.min(15, S.age + (fast ? h / 24 * SIM.fastYearsPerDay : dt * 1000 / YEAR)); if (fast) S.simT += dt * 1000 * SIM.fast; else S.simT = Date.now();
  if (box && sim) { S.sandAge = Math.min(15, S.sandAge + dt * (S.sandAge < 2 ? CONFIG.simulate.young : CONFIG.simulate.grown)); const r = $('slider'); if (r) { r.value = S.sandAge; $('sandl').textContent = ageText(S.sandAge); } if (S.sandAge >= 15) { sim = false; if ($('sim')) $('sim').setAttribute('aria-pressed', 'false'); } }
  const a = shownAge(); if (box) { if (Math.abs(a - ageInYears) > .002) wantAge(lerp(ageInYears, a, Math.min(1, dt * 10))); } else if (Math.abs(a - ageInYears) > .0016) wantAge(a);
  if (!box) { const s = stageAt(a); if (s > stageWas) journal('stage' + s, {}, 'good'); stageWas = s; const y = Math.floor(a); if (y > (S.bday ?? Math.floor(a))) journal('bday', { y }, 'good'); S.bday = y; }
}
/* polygonOffset pushes the lawn back by more world units the farther the camera is, until the soil below shows through. A near plane that grows with distance keeps that push the same */
const nearFor = d => .05 * Math.max(1, (d / 5.5) ** 2);
/* in landscape, sheets sit at the side and the dog moves over */
const aside = w => sideways() || w > 700 ? Math.min(.2 * w, 190) : 0;
function follow(dt) {
  const up = sheet === 'journal' ? 1.22 : sheet === 'adopt' && innerHeight < 720 ? .86 : sheet ? 1 : subOpen ? (innerHeight < 720 ? .85 : .42) : 0, side = sheet ? 1 : 0; if (Math.abs(side - slide) > .002) { slide += (side - slide) * (1 - Math.exp(-dt * 7)); cam.view.offsetX = aside(innerWidth) * slide; cam.updateProjectionMatrix(); } if (Math.abs(up - lift) > .002) { lift += (up - lift) * (1 - Math.exp(-dt * 7)); cam.view.offsetY = sideways() ? 0 : innerHeight * lerp(.035, innerWidth < 700 ? .27 : .035, lift); cam.updateProjectionMatrix(); } // an open sheet lifts the dog into view
  const g = clamp((P.size - .4) / .6, 0, 1), k = 1 - Math.exp(-dt * 3.2), f = view.follow, low = body.pose === 'curl' || body.pose === 'rest' ? .75 : 1; tgt.set(body.x * f + view.ox, lerp(.26, .62, g) * low + body.jump * .3, body.z * f + view.oz); if (view.head) tgt.lerp(joint.head.getWorldPosition(V()), view.head);
  const z = lerp(.60, 1, g) * view.dolly * (1 + .12 * lift), nz = lerp(zoom, z, 1 - Math.exp(-dt * 2.6)); cam.position.sub(ctl.target).multiplyScalar(nz / zoom); zoom = nz; ctl.target.lerp(tgt, k); cam.position.add(ctl.target); ctl.update(); if (cam.position.y < .05) cam.position.y = .05; const nr = nearFor(cam.position.distanceTo(ctl.target)); if (Math.abs(nr / cam.near - 1) > .02) { cam.near = nr; cam.updateProjectionMatrix(); }
}
/* the sun follows the dog in whole shadow-map texels. Sliding by fractions would make every shadow edge crawl */
const sunZ = V(), sunR = V(), sunU = V(), sunP = V(); function aimSun() { const s = (key.shadow.camera.right - key.shadow.camera.left) / key.shadow.mapSize.x; sunZ.set(sunX, 4.2, 3.2).normalize(); sunR.set(0, 1, 0).cross(sunZ).normalize(); sunU.crossVectors(sunZ, sunR); sunP.set(body.x, 0, body.z); const a = sunP.dot(sunR), b = sunP.dot(sunU); sunP.addScaledVector(sunR, Math.round(a / s) * s - a).addScaledVector(sunU, Math.round(b / s) * s - b); key.target.position.copy(sunP); key.position.set(sunP.x + sunX, sunP.y + 4.2, sunP.z + 3.2); }
/* 60 fps guard: on slow phones the resolution steps down, never the behaviour. If a step does not help (Low Power Mode caps Safari at 30 fps), it is undone and the guard rests */
const perf = { n: 0, t: 0, skip: 60, was: 0, from: 0, off: false, calm: 0, retry: 1 }; function guard(dt) { if (perf.off || perf.skip-- > 0) return; perf.t += dt; if (++perf.n < 90) return; const ms = perf.t / perf.n * 1000; perf.n = perf.t = 0; if (perf.was && ms > perf.was * .9) { pixel = perf.from; perf.off = true; fit = frame(); return; } if (ms <= 21 || pixel <= 1) { perf.was = 0; if (ms <= 18 && pixel < sharp && ++perf.calm > 25 && perf.retry-- > 0) { pixel = sharp; perf.skip = 40; fit = frame(); } } else { perf.calm = 0; perf.was = ms; perf.from = pixel; pixel = Math.max(1, pixel * .82); fit = frame(); perf.skip = 40; } }
function tick(dt) {
  T0 += dt; WIND.value += dt; if (homed) { clockwork(dt); think(dt); } else { body.v = 0; if (chance(dt * .3)) brain.face = pick(['curious', 'neutral', 'smile']); body.pose = 'sit'; }
  chooseFace(dt); animate(dt); carry(); moveBall(dt); voiceRings(); moveFly(dt); moveBits(dt); follow(dt);
  if (body.v > 1.7 * P.size && chance(dt * 9)) puff(onSnow() ? 'snow' : 'dirt', tmp2.set(body.x, .03, body.z), { k: .03, vy: .35, vx: rand(-.3, .3), vz: rand(-.3, .3), g: 2, life: .5, sway: 0 });
  const puffing = homed && brain.face === 'pant' && !S.asleep; if (!Voice.pant(puffing ? .22 : 0, pitchNow()) && puffing && (sweat -= dt) < 0) { sweat = .75; Sound.pant(); }
  if ((flyT -= dt) < 0) { const night = isNight() || sky.cloud > .5; if (fly.on && (night || (brain.id !== 'stalk' && chance(.5)))) { fly.on = false; flyT = rand(12, 30); } else if (!night && !fly.on) { fly.on = true; fly.p.set(...pick([[-3.6, 1.4, 1], [3.6, 1.3, -.5], [.5, 1.5, -3.6]])); prop.wingM.color.set(pick(['#fbbf24', '#f4a2b8', '#93c5fd', '#ffffff'])); flyT = rand(18, 40); } else flyT = 10; }
  if ((lightT -= dt) < 0) { lightT = .2; if (homed) weatherTick(.2); setHour(homed ? hourNow() : 10); } paintSky(dt); aimSun();
  if (homed) { if ((hudT -= dt) < 0) { hudT = .5; paintHud(); } if ((saveT -= dt) < 0) { saveT = 5; save(); } if (bubbleT > 0 && (bubbleT -= dt) <= 0) lastLine(); photoTick(dt); }
  renderer.render(scene, cam);
}
/* coming back after a while */
function comeBack(ms) { if (ms < 1500) return; catchUp(ms); if (S.scale === 'fast') S.simT += ms; reset(); S.asleep = false; if (ms > SIM.greetAfter) act('reunion', ms < 2 * HOUR ? greet : reunion, 4, ms / HOUR); }
/* before the curtain lifts: compile every shader in parallel and draw each prop once, so the first bowl or ball never stutters */
async function warmUp() { const hidden = []; scene.traverse(o => { if (!o.visible && o.parent === scene) { hidden.push(o); o.visible = true; } }); try { await Promise.race([renderer.compileAsync(scene, cam), new Promise(r => setTimeout(r, 5000))]); renderer.render(scene, cam); } finally { for (const o of hidden) o.visible = false; } }
/* phones may take the graphics memory back while the app is in the background. Three.js rebuilds it; if the phone never returns it, reload from the save */
let lost = 0; renderer.domElement.addEventListener('webglcontextlost', () => { if (homed) save(); clearTimeout(lost); const wait = () => { lost = setTimeout(() => document.hidden ? wait() : location.reload(), 4000); }; wait(); }); renderer.domElement.addEventListener('webglcontextrestored', () => clearTimeout(lost));
async function start() {
  growFur(); const skin = skinned(sculpt(), toon({ coat: 1, sten: 1 }), INK), fur = skinned(FUR.geo(), toon({ coat: 1, fur: 1, sten: 3 }), null); const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = hookFur; fur.customDepthMaterial = dm;
  const jawW = p => { const k = smoothstep(p.z, .625, .675); return [[BI.jaw, BI.head, 0, 0], [k, 1 - k, 0, 0]]; }; const jg = sculpt(jawPrim, jawW, .010, [-.09, 1.19, .55], [.18, .16, .31]), jr = jg.attributes.aReg; for (let i = 0; i < jr.count; i++) jr.setX(i, Math.max(jr.getX(i), 1 - smoothstep(jg.attributes.position.getZ(i), .68, .72))); // no ink where the jaw meets the throat
  skinned(jg, toon({ coat: 1, jaw: 1, sten: 1 }), INK); skinned(loftTail(), toon({ coat: 1, sten: 2 }), INKT); skinned(plumeLocks(), toon({ coat: 1, fur: 1, sten: 2 }), null).castShadow = false; // locks carry no ink, only the core has an outline
  makeEyes(); makeHeadParts(); makePetting(); makeStage(); scene.add(dog);
  const saved = store.get(SIM.save); if (saved && saved.needs && saved.traits) { S = tidy(saved); homed = true; if (S.lang) LANG = S.lang; } else S = newborn({}); eyeSet = S.eyes; updateAge(shownAge()); paintEyes(); stageWas = stageAt(shownAge());
  fit = frame(); addEventListener('resize', () => { const f = frame(); cam.position.sub(ctl.target).multiplyScalar(f / fit).add(ctl.target); fit = f; });
  zoom = lerp(.60, 1, clamp((P.size - .4) / .6, 0, 1)); ctl.target.set(0, .4, 0); cam.position.copy(V(.62, .30, 1).normalize().multiplyScalar(5.0 * fit * zoom)).add(ctl.target); body.yaw = .35;
  if (homed) { $('hud').hidden = false; buildHud(); comeBack(Math.max(0, Date.now() - (S.last || Date.now()))); save(); } else { openSheet('adopt'); lift = .99; slide = 1; fit = frame(); }
  let hid = 0; const leave = () => { if (homed) save(); Sound.rain(0); Voice.pant(0, 1); hid = Date.now(); }, back = () => { if (hid && homed) comeBack(Date.now() - hid); hid = 0; Sound.boot(); }; document.addEventListener('visibilitychange', () => document.hidden ? leave() : back()); addEventListener('pagehide', () => { if (homed) save(); }); // iOS closes pages without warning, so save early
  await warmUp();
  window.__h = { tick, cam, ctl, body, joint, P, X, A, voice, brain, view, act, DO, sky, skyAt, warmth, evening, windDown, openCard, speak, Voice, Sound, serve, throwBall, command, tug_, tug, reunion, greet, mind: mind_, guard, perf, aimSun, key, prim, sculpt, get pixel() { return pixel; }, fly, prop, HOLD, pet, zones, ball, renderer, scene, journal, live, catchUp, comeBack, weights: weights_, SIM, doAct, setScale, get S() { return S; }, get T() { return T0; }, get expression() { return expression; }, get tool() { return tool; }, updateAge, LINES, setHour, bits, THREE };
  paintUpdate(); $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 500);
  if (!window.__test) { let last = performance.now(); renderer.setAnimationLoop(t => { const raw = Math.max(0, (t - last) / 1000); last = t; if (raw < .5) guard(raw); tick(Math.min(.1, raw)); }); }
}
requestAnimationFrame(() => setTimeout(start, 30));
