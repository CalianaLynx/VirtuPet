/* ---- the recorded voice: real Husky takes, pitched up for a puppy. Until they are decoded, the synthesiser speaks ---- */
const TAKES = { woo1: ['woo-1', 'woo-2', 'woo-3', 'woo-4'], talk: ['talk-1', 'talk-2', 'talk-4', 'woo-3'], howl: ['howl-1', 'howl-2', 'howl-3', 'howl-4'], bark: ['bark-2', 'bark-3'] };
const Voice = (() => {
  const buf = {}; let asked = false, last = '', loop = null;
  function load(ac) { if (asked) return; asked = true; for (const n in CLIPS) { const raw = atob(CLIPS[n].b), a = new Uint8Array(raw.length); for (let i = 0; i < a.length; i++) a[i] = raw.charCodeAt(i); CLIPS[n].b = ''; ac.decodeAudioData(a.buffer, b => { buf[n] = b; }, () => { }); } }
  /* returns { len, jaw(t), rings } or null when nothing is ready. pitch: 1 grown, above 1 younger */
  function play(kind, pitch) {
    const set = (TAKES[kind === 'woo' ? 'woo1' : kind] || []).filter(n => buf[n]); if (!set.length) return null;
    const parts = [], count = kind === 'woo' ? 2 : kind === 'talk' ? 2 + (Math.random() * 2 | 0) : 1; let t = 0; for (let i = 0; i < count; i++) { let n = pick(set); if (n === last && set.length > 1) n = pick(set.filter(x => x !== last)); last = n; const rate = clamp(pitch * rand(.97, 1.04), .85, 1.9), len = CLIPS[n].d / rate; parts.push([t, len, rate, n]); Sound.clip(buf[n], t, len, rate); t += len + rand(.02, .10); }
    const jaw = s => { for (const [at, len, rate, n] of parts) if (s >= at && s < at + len) return (+CLIPS[n].e[Math.floor((s - at) * rate / .05)] || 0) / 9; return 0; }, rings = []; for (let s = .05, was = -1; s < t; s += .05) if (jaw(s) > .5 && s - was > .42) { rings.push(s); was = s; }
    return { len: t, jaw, rings: rings.length ? rings.slice(0, 5) : [.1] };
  }
  /* breathing with the mouth open, one loop whose loudness follows the face. false when it is not ready */
  function pant(v, pitch) { if (!buf['pant-loop']) return false; if (!loop) { if (!v) return true; loop = Sound.loop(buf['pant-loop']); if (!loop) return false; } loop(v, Math.sqrt(pitch)); return true; }
  return { load, play, pant, get ready() { return Object.keys(buf).length; } };
})();
const pitchNow = () => curve([2.1, 1.75, 1.25, 1.08, 1, 1, .92, .88], ageInYears);
