/* Suara disintesis langsung: lolongan, gonggongan, rengekan, dan omelan khas Husky. */
const Sound = (() => {
  let ac, out, on = true;
  const boot = () => { if (ac) { ac.resume && ac.resume(); return true; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = .5; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); return true; } catch (e) { return false; } };
  // pts: [waktu, nada, vokal 0=u 1=a, keras]
  function voice(pts, k = 1, rough = .06) {
    if (!on || !ac) return 0; const t0 = ac.currentTime + .02, end = pts[pts.length - 1][0];
    const o = ac.createOscillator(), o2 = ac.createOscillator(), vib = ac.createOscillator(), vg = ac.createGain(), g = ac.createGain(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g1 = ac.createGain(), g2 = ac.createGain();
    o.type = 'sawtooth'; o2.type = 'triangle'; vib.frequency.value = 5.2; vg.gain.value = 9 * k; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    f1.type = f2.type = 'bandpass'; f1.Q.value = 3.5; f2.Q.value = 5; lp.type = 'lowpass'; lp.frequency.value = 3400; g1.gain.value = 1; g2.gain.value = .5;
    o.connect(f1); o.connect(f2); o2.connect(g1); f1.connect(g1); f2.connect(g2); g1.connect(lp); g2.connect(lp); lp.connect(g); g.connect(out); g.gain.value = 0;
    pts.forEach(([t, f, v, l], i) => { const m = i ? 'linearRampToValueAtTime' : 'setValueAtTime', T = t0 + t; o.frequency[m](f * k, T); o2.frequency[m](f * k, T); f1.frequency[m]((380 + 520 * v) * Math.sqrt(k), T); f2.frequency[m]((820 + 700 * v) * Math.sqrt(k), T); g.gain[m](l * .5, T); });
    if (rough) { const n = noise(end), ng = ac.createGain(); ng.gain.value = rough; n.connect(ng); ng.connect(f1); n.start(t0); }
    for (const x of [o, o2, vib]) { x.start(t0); x.stop(t0 + end + .05); } return end;
  }
  function noise(d) { const b = ac.createBuffer(1, Math.max(1, ac.sampleRate * d), ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; return s; }
  function puff(d, f, q, l, at = 0) { if (!on || !ac) return; const n = noise(d), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(l, t + d * .3); g.gain.linearRampToValueAtTime(0, t + d); n.connect(b); b.connect(g); g.connect(out); n.start(t); }
  const r = (a, b) => a + Math.random() * (b - a);
  return {
    boot, set: v => on = v, get on() { return on; },
    howl: k => { const p = r(.94, 1.08), L = r(2.2, 3.4); return voice([[0, 270 * p, .2, 0], [.18, 330 * p, .5, .5], [.55, 520 * p, 1, .9], [L * .5, 560 * p, .55, 1], [L * .8, 500 * p, .15, .8], [L, 340 * p, 0, 0]], k); },
    talk: k => { const n = 3 + (Math.random() * 4 | 0), pts = [[0, 260, .3, 0]]; let t = .06; for (let i = 0; i < n; i++) { const f = r(230, 480); pts.push([t, f, r(.4, 1), r(.5, .9)]); t += r(.12, .28); pts.push([t, f * r(.7, 1.3), r(0, .6), r(.25, .6)]); t += r(.06, .14); } pts.push([t + .15, 220, .1, 0]); return voice(pts, k, .12); },
    bark: k => voice([[0, 300, .6, 0], [.03, 520, 1, 1], [.10, 360, .8, .8], [.17, 210, .3, 0]], k, .5),
    whine: k => voice([[0, 700, .1, 0], [.1, 860, .1, .22], [.35, 1040, .1, .28], [.6, 760, .1, 0]], k, 0),
    yip: k => voice([[0, 700, .7, 0], [.03, 980, .9, .6], [.12, 620, .5, 0]], k, .2),
    pant: () => { puff(.16, 1500, .8, .05); puff(.14, 2300, .8, .035, .2); },
    munch: () => puff(.07, r(1400, 2600), 1.5, .16), lap: () => puff(.06, r(500, 900), 3, .16), dig: () => puff(.13, r(700, 1300), .8, .12), snore: () => puff(1.1, 260, 1.5, .035), brush: () => puff(.18, 3200, .6, .05), water: () => puff(.8, 1800, .4, .08), shake: () => { for (let i = 0; i < 9; i++) puff(.07, 1000, .7, .09, i * .085); },
    click: () => puff(.02, 3200, 2, .4)
  };
})();
