/* =====================================================================
   10. SOUND: everything is synthesised with Web Audio, no files
   ===================================================================== */
const Sound = (() => {
  let ac, out, on = true; const r = (a, b) => a + Math.random() * (b - a);
  const boot = () => { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = .5; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); } Voice.load(ac); if (ac.state !== 'running') ac.resume().catch(() => { }); } catch (e) { } };
  const ok = () => on && ac && ac.state === 'running';
  const noise = d => { const b = ac.createBuffer(1, Math.max(1, ac.sampleRate * d), ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; return s; };
  /* a dog's throat: saw + triangle through two moving formants. pts: [time, pitch, vowel 0 = u .. 1 = a, loudness] */
  function throat(pts, k, rough = .06) {
    if (!ok()) return; const t0 = ac.currentTime + .02, end = pts[pts.length - 1][0], N = () => ac.createGain(), B = () => ac.createBiquadFilter(), o = ac.createOscillator(), o2 = ac.createOscillator(), vib = ac.createOscillator(), vg = N(), g = N(), f1 = B(), f2 = B(), lp = B(), g1 = N(), g2 = N();
    o.type = 'sawtooth'; o2.type = 'triangle'; vib.frequency.value = 5.2; vg.gain.value = 9 * k; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency); f1.type = f2.type = 'bandpass'; f1.Q.value = 3.5; f2.Q.value = 5; lp.type = 'lowpass'; lp.frequency.value = 3400; g2.gain.value = .5;
    o.connect(f1); o.connect(f2); o2.connect(g1); f1.connect(g1); f2.connect(g2); g1.connect(lp); g2.connect(lp); lp.connect(g); g.connect(out); g.gain.value = 0;
    pts.forEach(([t, f, v, l], i) => { const m = i ? 'linearRampToValueAtTime' : 'setValueAtTime', T = t0 + t; o.frequency[m](f * k, T); o2.frequency[m](f * k, T); f1.frequency[m]((380 + 520 * v) * Math.sqrt(k), T); f2.frequency[m]((820 + 700 * v) * Math.sqrt(k), T); g.gain[m](l * .5, T); });
    if (rough) { const n = noise(end), ng = N(); ng.gain.value = rough; n.connect(ng); ng.connect(f1); n.start(t0); } for (const x of [o, o2, vib]) { x.start(t0); x.stop(t0 + end + .05); }
  }
  function air(d, f, q, l, at = 0) { if (!ok()) return; const n = noise(d), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(l, t + d * .3); g.gain.linearRampToValueAtTime(0, t + d); n.connect(b); b.connect(g); g.connect(out); n.start(t); }
  function tone(f0, f1, d, l) { if (!ok()) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(l, t + .02); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .02); }
  /* rain is one endless loop whose loudness follows the shower; thunder is low noise that rolls away */
  let rg = null; function rain(v) { if (!ac) return; v = on ? v : 0; if (!rg) { if (v < .02 || !ok()) return; const n = noise(3), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(); n.loop = true; hp.type = 'highpass'; hp.frequency.value = 700; lp.type = 'lowpass'; lp.frequency.value = 5200; rg = ac.createGain(); rg.gain.value = 0; n.connect(hp); hp.connect(lp); lp.connect(rg); rg.connect(out); n.start(); } rg.gain.setTargetAtTime(v * .075, ac.currentTime, .3); }
  function thunder() { if (!ok()) return; const n = noise(4), lp = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(70, t + 3.6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.55, t + .12); g.gain.linearRampToValueAtTime(.22, t + .7); g.gain.linearRampToValueAtTime(.38, t + 1.1); g.gain.linearRampToValueAtTime(0, t + 3.9); n.connect(lp); lp.connect(g); g.connect(out); n.start(t); }
  function clip(b, at, len, rate) { if (!ok()) return; const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime + .01 + at; s.buffer = b; s.playbackRate.value = rate; g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9, t + .015); g.gain.setValueAtTime(.9, t + Math.max(.02, len - .06)); g.gain.linearRampToValueAtTime(0, t + len); s.connect(g); g.connect(out); s.start(t); s.stop(t + len + .05); }
  function loop(b) { if (!ok()) return null; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(out); s.start(); return (v, rate) => { s.playbackRate.value = rate; g.gain.setTargetAtTime(on ? v : 0, ac.currentTime, .15); }; }
  return { boot, throat, rain, thunder, clip, loop, get on() { return on; }, set on(v) { on = v; }, pant: () => { air(.16, 1500, .8, .05); air(.14, 2300, .8, .035, .2); }, munch: () => air(.07, r(1400, 2600), 1.5, .16), lap: () => air(.06, r(500, 900), 3, .16), dig: () => air(.13, r(700, 1300), .8, .12), snore: () => air(1.1, 260, 1.5, .035), brush: () => air(.18, 3200, .6, .05), pour: () => air(.8, 1800, .4, .08), sniff: () => { air(.07, 2600, .8, .06); air(.07, 2900, .8, .05, .13); }, shake: () => { for (let i = 0; i < 9; i++) air(.07, 1000, .7, .09, i * .085); }, boing: () => tone(240, 420, .12, .12), whistle: () => { tone(1500, 2300, .16, .10); setTimeout(() => tone(1900, 2700, .22, .10), 190); } };
})();
/* Huskies rarely bark. They howl, "woo-woo" and grumble. Every call returns its length and drives the jaw and the sound rings. */
function speak(kind) {
  const r = (a, b) => a + Math.random() * (b - a), k = pitchNow(), pts = [], syl = []; let t = 0; { const c = Voice.play(kind, k); voice.env = c ? c.jaw : null; if (c) { voice.syl = []; voice.end = c.len; voice.t = 0; voice.rings = c.rings; return c.len; } if (kind === 'bark') kind = 'woo1'; }
  const add = (len, f0, f1, f2, vow, g) => { syl.push([t, t + len, g]); pts.push([t, f0, vow * .3, 0], [t + len * .25, f1, vow, g], [t + len * .7, f1 * .96, vow * .6, g * .85], [t + len, f2, .05, 0]); t += len; };
  if (kind === 'howl') { const p = r(.94, 1.08), L = r(2.3, 3.3); syl.push([0, L, 1]); pts.push([0, 270 * p, .2, 0], [.18, 330 * p, .5, .5], [.55, 520 * p, 1, .9], [L * .5, 560 * p, .55, 1], [L * .8, 500 * p, .15, .8], [L, 340 * p, 0, 0]); t = L; }
  else if (kind === 'talk') { const n = 3 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) { add(r(.18, .42), r(230, 300), r(300, 480), r(210, 330), r(.5, 1), r(.55, .95)); t += r(.03, .10); } }
  else if (kind === 'whine') { add(.6, 640, 960, 720, .1, .26); }
  else if (kind === 'huff') { add(.22, 240, 280, 170, .4, .35); }
  else { const n = kind === 'woo1' ? 1 : 2 + (Math.random() < .4); for (let i = 0; i < n; i++) { add(r(.32, .55), 250, r(380, 500), 300, .75, r(.7, 1)); t += .09; } } // the classic "woo-woo"
  Sound.throat(pts, k, kind === 'huff' ? .4 : .09); voice.syl = syl; voice.t = 0; voice.rings = syl.map(s => s[0] + .05); if (kind === 'howl') voice.rings = [.4, .9, 1.4, 1.9]; return t;
}
/* sound rings: they leave the muzzle sideways, or to both sides of the head when the dog faces the camera */
function voiceRings() {
  while (voice.rings && voice.rings.length && voice.t > voice.rings[0]) { voice.rings.shift(); const m = joint.nose.getWorldPosition(V()), d = V(0, 0, 1).applyQuaternion(joint.head.getWorldQuaternion(new THREE.Quaternion())), right = V(1, 0, 0).applyQuaternion(cam.quaternion), up = V(0, 1, 0).applyQuaternion(cam.quaternion), x = d.dot(right), y = d.dot(up), z = P.size;
    const ring = (sx, sy, off) => { const n = Math.hypot(sx, sy), a = Math.atan2(sy, sx); for (let i = 0; i < 2; i++) puff('wave', m.clone().addScaledVector(right, sx / n * (off + i * .10) * z).addScaledVector(up, sy / n * (off + i * .10) * z), { k: (.13 + i * .07) * z, life: .75, rot: a, sway: 0, vy: sy / n * .22, vx: right.x * sx / n * .22, vz: right.z * sx / n * .22 }); };
    if (Math.hypot(x, y) > .62) ring(x, y, .10); else { ring(1, .25, .30); ring(-1, .25, .30); } }
}
