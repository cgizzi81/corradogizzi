// Costruzione delle geometrie: lettura dei modelli CAD, solidi di rotazione dell'occhio, tubi curvi, veli.
import { BufferGeometry, Float32BufferAttribute, Shape, ShapeGeometry, Vector2, Vector3, CatmullRomCurve3, Matrix4 } from 'three';

export const rad = g => g * Math.PI / 180;
const byte = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

export const geo = (pos, nor, idx) => {
  const b = new BufferGeometry();
  b.setAttribute('position', new Float32BufferAttribute(pos, 3));
  if (nor) b.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  if (idx) b.setIndex(idx);
  if (!nor) b.computeVertexNormals();
  return b;
};
export const decodifica = m => geo(
  Array.from(new Int16Array(byte(m.pos)), x => x * m.max / 32767),
  Array.from(new Int16Array(byte(m.nor)), x => x / 32767), Array.from(new Uint16Array(byte(m.idx))));

// ── Coordinate dell'occhio: centro del globo nell'origine, z verso la cornea.
// th = angolo dall'asse ottico, fi = meridiano (gradi, 90 = in alto), R in mm.
export const LIMBUS = 0.514;
export const suGlobo = (R, th, fi) => new Vector3(R * Math.sin(th) * Math.cos(rad(fi)), R * Math.sin(th) * Math.sin(rad(fi)), R * Math.cos(th));
export const nelPiano = ([u, z], fi) => new Vector3(u * Math.cos(rad(fi)), u * Math.sin(rad(fi)), z);

// Terna locale sul globo: x lungo il meridiano (verso dietro), y di lato, z in fuori
export function terna(R, th, fi) {
  const z = suGlobo(1, th, fi), x = suGlobo(1, th + Math.PI / 2, fi), y = new Vector3().crossVectors(z, x);
  return new Matrix4().makeBasis(x, y, z).setPosition(z.clone().multiplyScalar(R));
}

// Solido di rotazione di un profilo chiuso [u, z] fra due meridiani, con le facce del taglio
// parti: 'tutto', 'guscio' (senza le facce del taglio) o 'facce' (solo quelle)
export function rotazione(prof, da, a, seg = 72, parti = 'tutto') {
  const n = prof.length, pos = [], nor = [], idx = [];
  let area = 0;
  for (let i = 0; i < n; i++) { const p = prof[i], q = prof[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
  const s = area > 0 ? 1 : -1;
  const lati = prof.map((p, i) => { const q = prof[(i + 1) % n], d = [q[0] - p[0], q[1] - p[1]], m = Math.hypot(...d) || 1; return [s * d[1] / m, -s * d[0] / m]; });
  const media = (x, y) => { if (x[0] * y[0] + x[1] * y[1] < 0.75) return x; const m = [x[0] + y[0], x[1] + y[1]], k = Math.hypot(...m); return [m[0] / k, m[1] / k]; };
  if (parti !== 'facce') for (let i = 0; i < n; i++) {
    const p = prof[i], q = prof[(i + 1) % n];
    if (p[0] < 1e-6 && q[0] < 1e-6) continue;               // lato sull'asse
    const np = media(lati[i], lati[(i + n - 1) % n]), nq = media(lati[i], lati[(i + 1) % n]), base = pos.length / 3;
    for (let k = 0; k <= seg; k++) {
      const f = rad(da + (a - da) * k / seg), c = Math.cos(f), e = Math.sin(f);
      pos.push(p[0] * c, p[0] * e, p[1], q[0] * c, q[0] * e, q[1]);
      nor.push(np[0] * c, np[0] * e, np[1], nq[0] * c, nq[0] * e, nq[1]);
      if (k) { const j = base + k * 2; idx.push(j - 2, j - 1, j, j, j - 1, j + 1); }
    }
  }
  if (parti !== 'guscio' && a - da < 359.9) for (const [f, verso] of [[da, -1], [a, 1]]) {
    const g = new ShapeGeometry(new Shape(prof.map(p => new Vector2(...p)))), P = g.attributes.position, base = pos.length / 3, c = Math.cos(rad(f)), e = Math.sin(rad(f));
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i) * c, P.getX(i) * e, P.getY(i)); nor.push(-e * verso, c * verso, 0); }
    for (const i of g.index.array) idx.push(base + i);
  }
  return geo(pos, nor, idx);
}

// Velo sul globo: altezza h(th, fi) sopra il raggio 12, fra due angoli e due meridiani
export function velo(h, [t0, t1], [f0, f1], nt = 60, nf = 60) {
  const pos = [], idx = [];
  for (let i = 0; i <= nt; i++) for (let k = 0; k <= nf; k++) {
    const t = t0 + (t1 - t0) * i / nt, f = f0 + (f1 - f0) * k / nf;
    pos.push(...suGlobo(12 + h(t, f), t, f));
    if (i && k) { const j = i * (nf + 1) + k; idx.push(j, j - 1, j - nf - 1, j - 1, j - nf - 2, j - nf - 1); }
  }
  return geo(pos, null, idx);
}
// Faccia di un velo sul piano del taglio, dal raggio 12 all'altezza h
export function facciaVelo(h, [t0, t1], fi, n = 80, base = () => 0.01) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * i / n;
    pos.push(...suGlobo(12 + base(t), t, fi), ...suGlobo(12 + Math.max(base(t), h(t, fi)), t, fi));
    if (i) { const j = i * 2; idx.push(j - 2, j - 1, j, j, j - 1, j + 1); }
  }
  return geo(pos, null, idx);
}

// Curva nel piano di un meridiano, per punti [u, z]
export const curva = (punti, fi) => new CatmullRomCurve3(punti.map(p => nelPiano(p, fi)), false, 'centripetal');

// Piega un modello dritto (asse x, da −L/2 a L/2) lungo una curva: x diventa lunghezza d'arco
export function piega(g, c, fi, L, passo = 0.12) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, pos = [], nor = [];
  const v = i => [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)];
  const mix = (a, b, x) => { const t = (x - a[0]) / (b[0] - a[0]); return a.map((q, i) => i ? q + (b[i] - q) * t : x); };
  const out = [];
  for (let i = 0; i < I.length; i += 3) {                    // affetta i triangoli lungo x, sennò restano dritti
    let resto = [v(I[i]), v(I[i + 1]), v(I[i + 2])];
    const xs = resto.map(q => q[0]), fine = Math.max(...xs);
    for (let x = (Math.floor(Math.min(...xs) / passo + 1e-6) + 1) * passo; resto.length > 2; x += passo) {
      const dentro = [], fuori = [];
      resto.forEach((a, j) => {
        const b = resto[(j + 1) % resto.length];
        if (a[0] <= x) dentro.push(a); if (a[0] >= x) fuori.push(a);
        if ((a[0] - x) * (b[0] - x) < 0) { const m = mix(a, b, x); dentro.push(m); fuori.push(m); }
      });
      for (let k = 2; k < dentro.length; k++) out.push(dentro[0], dentro[k - 1], dentro[k]);
      if (x >= fine) break;
      resto = fuori;
    }
  }
  const tot = c.getLength(), lato = new Vector3(-Math.sin(rad(fi)), Math.cos(rad(fi)), 0), cache = new Map();
  const terna3 = x => {
    const k = Math.round(x * 1e4);
    if (!cache.has(k)) {
      const u = Math.max(0, Math.min(1, (x + L / 2) / tot)), t = c.getTangentAt(u), n = new Vector3().crossVectors(t, lato).normalize();
      cache.set(k, { o: c.getPointAt(u), t, n: n.dot(new Vector3(Math.cos(rad(fi)), Math.sin(rad(fi)), 1)) < 0 ? n.negate() : n });
    }
    return cache.get(k);
  };
  for (const q of out) {
    const { o, t, n } = terna3(q[0]);
    const p = o.clone().addScaledVector(lato, q[1]).addScaledVector(n, q[2]);
    const m = new Vector3().addScaledVector(t, q[3]).addScaledVector(lato, q[4]).addScaledVector(n, q[5]).normalize();
    pos.push(...p); nor.push(...m);
  }
  return geo(pos, nor);
}

// Solido a sei facce descritto da pos(a, b, c), con a, b, c da 0 a 1
export function cassa(pos, na, nb) {
  const P = [], I = [];
  const faccia = (f, n, m) => { const o = P.length / 3; for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { P.push(...f(i / n, k / m)); if (i && k) { const j = o + i * (m + 1) + k; I.push(j, j - 1, j - m - 1, j - 1, j - m - 2, j - m - 1); } } };
  for (const e of [0, 1]) { faccia((a, b) => pos(a, b, e), na, nb); faccia((a, c) => pos(a, e, c), na, 1); faccia((b, c) => pos(e, b, c), nb, 1); }
  return geo(P, null, I);
}
