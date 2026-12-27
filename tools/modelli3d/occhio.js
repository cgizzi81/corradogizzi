// L'occhio in 3D: i profili della sezione dei depliant, fatti ruotare attorno all'asse ottico.
import { Group, Mesh, MeshPhysicalMaterial, DoubleSide, CylinderGeometry } from 'three';
import { rotazione } from './forme.js';

const mat = (color, o = {}) => new MeshPhysicalMaterial({ color, roughness: 0.6, side: DoubleSide, ...o });
export const TESSUTI = {
  sclera: () => mat(0xe6cdb8), coroide: () => mat(0xa9705a), uvea: () => mat(0x8f5f4a),
  cristallino: () => mat(0xf3e6d6, { roughness: 0.25, transparent: true, opacity: 0.9 }),
  cornea: () => mat(0xb9ecf2, { roughness: 0.08, transparent: true, opacity: 0.32, depthWrite: false }),
  congiuntiva: () => mat(0xe9a596, { transparent: true, opacity: 0.32, depthWrite: false }),
  acqua: () => mat(0x35a7d8, { roughness: 0.15, transparent: true, opacity: 0.45, depthWrite: false }),
};

// Chiude dietro i gusci che nella sezione dei depliant sfumano prima del polo posteriore
export function chiudi(p) {
  const th = p.map(([u, z]) => Math.atan2(u, z)), k = th.indexOf(Math.max(...th));
  const i = Math.abs(th[(k + 1) % p.length] - th[k]) < 0.02 ? k : (k + p.length - 1) % p.length, j = (i + 1) % p.length;
  const arco = (q, verso) => { const R = Math.hypot(...q), t = Math.atan2(...q); return Array.from({ length: 13 }, (_, s) => { const a = t + (Math.PI - t) * s / 12; return [Math.max(0, R * Math.sin(a)), R * Math.cos(a)]; })[verso ? 'slice' : 'reverse'](); };
  return [...p.slice(0, i), ...arco(p[i], true), ...arco(p[j], false), ...p.slice(j + 1)].filter((q, n, a) => !n || Math.hypot(q[0] - a[n - 1][0], q[1] - a[n - 1][1]) > 1e-5);
}

// La sezione dei depliant fa arrivare la punta della cornea fin sopra il canale di Schlemm. Visto da vicino
// il canale deve stare nella sclera, dietro la linea di Schwalbe: qui la giunzione si porta più avanti.
export function angoloFine(prof) {
  const P = (R, t) => [R * Math.sin(t), R * Math.cos(t)], E = [5.5, 10.8788], A = P(11.64, 0.612), S = P(11.3, 0.5336), N = P(11.62, 0.545);
  const dove = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2); return { t, d: Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1]) }; };
  const sposta = p => {
    if (Math.abs(Math.hypot(...p) - 11.3) < 0.004) return p;
    const c = [dove(p, E, A), dove(p, S, A)].filter(q => q.t > 0.02 && q.t < 1.02 && q.d < 0.07).sort((a, b) => a.d - b.d)[0];
    return c ? [p[0] + (N[0] - A[0]) * c.t, p[1] + (N[1] - A[1]) * c.t] : p;
  };
  return { ...prof, sclera: prof.sclera.map(sposta), cornea: prof.cornea.map(sposta) };
}

// tolto: [da, a] in gradi, lo spicchio rimosso per guardare dentro (null = occhio intero)
export function creaOcchio(prof, tolto, fine) {
  if (fine) prof = angoloFine(prof);
  const g = new Group(), da = tolto ? tolto[1] : 0, a = tolto ? tolto[0] + 360 : 360;
  const parti = { sclera: chiudi(prof.sclera), coroide: chiudi(prof.coroide), uvea: prof.uvea, cristallino: prof.cristallino, cornea: prof.cornea };
  for (const [k, p] of Object.entries(parti)) {
    const m = new Mesh(rotazione(p, da, a, k === 'uvea' ? 96 : 72, k === 'cornea' ? 'guscio' : 'tutto'), TESSUTI[k]());
    m.name = k;
    if (k === 'cornea') m.renderOrder = 5;
    g.add(m);
  }
  // la cornea è trasparente, ma nel taglio si vede piena, come nella sezione dei depliant
  if (tolto) g.add(new Mesh(rotazione(prof.cornea, da, a, 1, 'facce'), mat(0x8fcbd2, { roughness: 0.35 })));
  const nervo = new Mesh(new CylinderGeometry(1.6, 1.9, 5, 32).rotateX(Math.PI / 2), mat(0xe0c4a4));
  nervo.name = 'nervo';
  nervo.position.set(-2.8, 0, -13.8);
  g.add(nervo);
  return g;
}
