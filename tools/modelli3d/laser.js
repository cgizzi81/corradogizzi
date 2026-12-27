// Trattamenti laser: SLT, iridotomia YAG e ciclofotocoagulazione. Come la trabeculectomia, scene costruite in codice
// sull'occhio dei depliant. Scelte di Corrado (23 e 27/12/2026): SLT a 360° con circa 100 spot; iridotomia superiore a
// ore 11; ciclo a onda continua con G-Probe, 40 punti fermi, 10 per quadrante, risparmiando ore 3 e ore 9. Misure in mm.
import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, MeshBasicMaterial, DoubleSide, AdditiveBlending, TubeGeometry, CylinderGeometry, CircleGeometry, SphereGeometry, CatmullRomCurve3, Vector3, Matrix4, Float32BufferAttribute, InstancedMesh, Color } from 'three';
import { LIMBUS, suGlobo, nelPiano, terna, rotazione, velo, cassa, geo, rad } from './forme.js';
import { TESSUTI } from './occhio.js';

export const P = (R, t) => [R * Math.sin(t), R * Math.cos(t)];
export const liscio = x => { const e = Math.max(0, Math.min(1, x)); return e * e * (3 - 2 * e); };
export const serie = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
export const pezzo = (g, m, ordine = 0) => { const o = new Mesh(g, m); o.renderOrder = ordine; return o; };
export const insieme = (...p) => { const g = new Group(); g.add(...p.flat(9).filter(Boolean)); return g; };
export const interpola = (tab, x) => { if (x <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [a, p] = tab[i - 1], [b, q] = tab[i]; return p + (q - p) * liscio((x - a) / (b - a)); } return tab.at(-1)[1]; };

export const luceM = (color, opacity, o = {}) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide, ...o });
export const vetro = o => new MeshPhysicalMaterial({ color: 0xd4e8f5, roughness: 0.06, transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide, ...o });
export const pupillaNera = o => { o.getObjectByName('cristallino').material = new MeshPhysicalMaterial({ color: 0x080606, roughness: 0.85 }); return o; };

// disco luminoso che sfuma verso il bordo; m = matrice che lo mette in posa (il disco nasce nel piano xy)
export function alone(r, colore, op, m, extra = {}) {
  const g = new CircleGeometry(r, 48), c = new Color(colore), col = [];
  const K = 7, pos = [], idx = [];
  for (let i = 0; i <= K; i++) for (let k = 0; k <= 48; k++) { const q = i / K, a = k / 24 * Math.PI; pos.push(r * q * Math.cos(a), r * q * Math.sin(a), 0); col.push(c.r, c.g, c.b, op * (1 - q) ** 1.4); if (i && k) { const j = i * 49 + k; idx.push(j, j - 1, j - 49, j - 1, j - 50, j - 49); } }
  g.dispose();
  const h = geo(pos, null, idx); h.setAttribute('color', new Float32BufferAttribute(col, 4));
  const o = pezzo(h, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, ...extra }), 7);
  o.applyMatrix4(m); return o;
}
// posa sulla faccia del taglio al meridiano fi, spostata di s verso chi guarda
export const sulTaglio = ([u, z], fi, s = 0.012) => { const x = nelPiano([1, 0], fi), y = new Vector3(0, 0, 1), n = new Vector3().crossVectors(x, y); return new Matrix4().makeBasis(x, y, n).setPosition(nelPiano([u, z], fi).addScaledVector(n, s)); };
export const tratto = (a, b, ra, rb, m, ordine = 7) => { const d = new Vector3().subVectors(b, a), g = new CylinderGeometry(rb, ra, d.length(), 32, 1, true), o = pezzo(g, m, ordine); o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize()); o.position.copy(a).addScaledVector(d, 0.5); return o; };

// ── Angolo: trabecolato, canale di Schlemm, vene collettrici (stesse posizioni dell'iStent) ──
export const TH = 0.556, RC = 11.375;
const rett = (R1, R2, a, b) => [P(R1, a), P(R2, a), P(R2, b), P(R1, b)];
export const trabecolato = (a, b, o) => pezzo(rotazione(rett(11.2, 11.302, 0.5365, 0.579), a, b, 140), new MeshPhysicalMaterial({ color: 0xc98f3e, roughness: 0.8, side: DoubleSide, ...o }));
const canaleP = Array.from({ length: 24 }, (_, i) => { const a = i / 12 * Math.PI; return P(RC + 0.075 * Math.cos(a), TH + 0.155 / RC * Math.sin(a)); });
const collettore = fi => new CatmullRomCurve3([suGlobo(RC, TH, fi), suGlobo(11.62, TH + 0.012, fi - 1), suGlobo(11.85, TH + 0.045, fi + 0.6), suGlobo(12.05, TH + 0.085, fi - 0.6), suGlobo(12.07, TH + 0.17, fi + 1)]);

export function slt(_, occhio, prof) {
  const VERDE = 0x5dff8a;
  // ── Il trattamento: mezzo occhio, lente gonioscopica con lo specchio, raggio ──
  const F = 90, faccia = q => nelPiano(q, F);
  const bersaglio = [5.9, 9.47], SP = [-6.0, 15.97];               // lo specchio rimanda sul trabecolato opposto
  const fuori = prof.cornea.slice(0, prof.cornea.findIndex(q => q[0] >= 5.45) + 1).map(([u, z]) => [u, z + 0.07]);
  const lenteP = [...fuori, [5.9, 10.56], [6.45, 10.22], [6.75, 10.35], [6.5, 12.2], [8.3, 18.6], [8.3, 19.7], [0, 19.7]];
  const o = [bersaglio[0] - SP[0], bersaglio[1] - SP[1]], ol = Math.hypot(...o), dir = o.map(x => x / ol), nl = Math.hypot(dir[0], dir[1] + 1), n = [dir[0] / nl, (dir[1] + 1) / nl];
  const lungoSp = new Vector3(0, -n[1], n[0]), normSp = new Vector3(0, n[0], n[1]);
  const specchio = pezzo(cassa((a, b, c) => { const l = (a - 0.5) * 5.0; return faccia(SP).addScaledVector(lungoSp, l).addScaledVector(normSp, -0.16 * c - 0.012).add(new Vector3(-3.4 * b * Math.sqrt(1 - ((a - 0.5) * 1.1) ** 2), 0, 0)); }, 16, 8), new MeshStandardMaterial({ color: 0xe3edf3, metalness: 0.9, roughness: 0.15, side: DoubleSide }));
  const ingresso = [SP[0], 23], mezza = [90, 270];
  const raggio = [[ingresso, SP, 0.2, 0.2], [SP, bersaglio, 0.2, 0.17]].flatMap(([a, b, ra, rb]) => [tratto(faccia(a), faccia(b), ra, rb, luceM(VERDE, 0.42)), tratto(faccia(a), faccia(b), ra * 0.4, rb * 0.4, luceM(0xeafff0, 0.9), 8)]);
  const colpo = [alone(1.0, VERDE, 0.95, sulTaglio(bersaglio, F)), alone(0.35, 0xffffff, 1, sulTaglio(bersaglio, F, 0.016))];
  const lente = [pezzo(rotazione(lenteP, ...mezza, 72, 'guscio'), vetro({ opacity: 0.16 }), 5), pezzo(rotazione(lenteP, 90, 90, 1, 'facce'), vetro({ opacity: 0.2, side: DoubleSide }), 4), pezzo(rotazione(lenteP, 270, 270, 1, 'facce'), vetro({ opacity: 0.2 }), 4),
    pezzo(rotazione([[8.33, 18.65], [8.6, 18.65], [8.6, 19.78], [8.33, 19.78]], ...mezza, 72), new MeshStandardMaterial({ color: 0x20262f, roughness: 0.5, side: DoubleSide })), specchio];
  const trattamento = insieme(occhio([-90, 90], true), trabecolato(90, 270), lente, raggio, colpo);

  // ── Gli spot: occhio intero di fronte; il trabecolato è coperto dal limbus, quindi si vede in trasparenza ──
  const N = 100, disco = new CircleGeometry(0.165, 24), spot = new InstancedMesh(disco, new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }), N);
  const pose = serie(0, N - 1, N - 1).map(i => suGlobo(11.19, TH, 90 - i * 3.6)), M = new Matrix4(), spento = new Color(0x9fd8b0), acceso = new Color(0xffffff), fatto = new Color(0x46e07a), c = new Color();
  pose.forEach((p, i) => { spot.setMatrixAt(i, M.makeTranslation(...p)); spot.setColorAt(i, fatto); });
  spot.renderOrder = 9; spot.frustumCulled = false;
  const tutti = insieme(pupillaNera(occhio(null, true)), pezzo(rotazione(rett(11.2, 11.302, 0.5365, 0.579), 0, 360, 180), luceM(0xe0a04a, 0.55, { depthTest: false }), 6), spot);
  // gli spot si accendono uno dopo l'altro, poi restano tutti visibili per un po'
  const animaSpot = t => { const k = ((t - 3) / 9 % 1.5 + 1.5) % 1.5 * N, giro = t > 3.001; for (let i = 0; i < N; i++) { const e = k - i; spot.setColorAt(i, !giro || e > 3 ? fatto : e >= 0 ? c.lerpColors(acceso, fatto, e / 3) : spento); spot.setMatrixAt(i, M.makeScale(...Array(3).fill(giro && e < 0 ? 0.35 : giro && e < 3 ? 1.5 - e / 6 : 1)).setPosition(pose[i])); } spot.instanceColor.needsUpdate = spot.instanceMatrix.needsUpdate = true; };

  // ── Da vicino: sezione dell'angolo al meridiano 0, granuli di pigmento dentro il trabecolato ──
  const vena = [-9, -30, -44].map(collettore), azzurro = op => luceM(0x4db8e6, op, { depthTest: false });
  const angolo = () => [occhio([0, 90], true), trabecolato(90, 360), pezzo(rotazione(canaleP, -86, 0.04, 80), azzurro(0.24), 6), pezzo(rotazione(canaleP, -0.6, 0.06, 1), luceM(0x1f6f96, 1), 1), ...vena.map(q => pezzo(new TubeGeometry(q, 30, 0.045, 10), azzurro(0.42), 6))];
  const SPOT0 = -0.3, granuli = (dentro, colore, r) => {
    const pos = Array.from({ length: 520 }, (_, i) => { const [a, b, d] = [12.9898, 78.233, 37.719].map(k => { const x = Math.sin((i + 1) * k) * 43758.5453; return x - Math.floor(x); }), taglio = i % 5 === 0; return suGlobo(taglio ? 11.21 + 0.085 * d : 11.196, 0.5385 + 0.0385 * a, taglio ? 0.02 : -9 * b); })
      .filter(p => (p.distanceTo(suGlobo(11.2, TH, SPOT0)) < 0.215) === dentro);
    const g = new InstancedMesh(new SphereGeometry(r, 10, 8), colore, pos.length);
    pos.forEach((p, i) => g.setMatrixAt(i, M.makeTranslation(...p)));
    g.frustumCulled = false; g.renderOrder = 3; return g;
  };
  const pigmento = () => new MeshStandardMaterial({ color: 0x4a2a14, roughness: 0.7 });
  const colpiti = new MeshBasicMaterial({ color: 0xc8ffd6 }), posa = terna(11.185, TH, SPOT0), macchia = [alone(0.2, VERDE, 0.5, posa.clone().multiply(new Matrix4().makeTranslation(0, 0, -0.012)))];
  // il fascio si ferma esattamente sulla superficie del trabecolato
  const fascio = (() => { const A = nelPiano([3.6, 9.86], SPOT0 - 3), d = suGlobo(11.2, TH, SPOT0).sub(A).normalize(), e = new Vector3(0, 0, 1).cross(d).normalize(), h = new Vector3().crossVectors(d, e), pos = [], idx = [];
    for (let k = 0; k <= 40; k++) { const g = k / 20 * Math.PI, a = A.clone().addScaledVector(e, 0.19 * Math.cos(g)).addScaledVector(h, 0.19 * Math.sin(g)), b = a.dot(d), l = -b + Math.sqrt(b * b - a.lengthSq() + 11.19 ** 2); pos.push(...a, ...a.clone().addScaledVector(d, l)); if (k) { const j = k * 2; idx.push(j - 2, j - 1, j, j, j - 1, j + 1); } }
    return [pezzo(geo(pos, null, idx), luceM(VERDE, 0.2), 7)]; })();
  const buio = new Color(0x5b3a1c), vivo = new Color(0xd6ffe0);
  const animaColpo = t => { const e = t > 3.001 ? Math.exp(-((t * 0.9) % 1) * 4) : 0.8; colpiti.color.lerpColors(buio, vivo, e); fascio[0].material.opacity = 0.05 + 0.3 * e; macchia[0].material.opacity = 0.25 + 0.75 * e; };
  const vicino = insieme(angolo(), granuli(false, pigmento(), 0.0085), granuli(true, colpiti, 0.0115), macchia, fascio);

  const via = (fi, q) => { const a = q.getPoint(0), f1 = Math.atan2(a.y, a.x) * 180 / Math.PI;
    return { n: 60, v: 0.05, r: 0.013, sopra: true, punti: [suGlobo(9.7, TH - 0.1, fi - 1), suGlobo(10.6, TH - 0.02, fi), suGlobo(11.1, TH, fi), suGlobo(11.25, TH, fi), suGlobo(RC, TH, fi), ...serie(0.2, 1, 4).map(k => suGlobo(RC, TH, fi + (f1 - fi) * k)), ...serie(0.25, 1, 3).map(k => q.getPoint(k))], largo: [0.7, 0.35, 0.2, 0.14, 0.05, ...Array(5).fill(0.045), ...Array(4).fill(0.02)] }; };
  const funziona = insieme(angolo(), granuli(false, pigmento(), 0.0085));
  const nota = R => suGlobo(R, TH, 0), zona = { largo: 2.1, basso: 1.3, giro: 20, alto: 52, dentro: true, punto: [...nota(11.32)] };
  return {
    gruppi: { trattamento, spot: tutti, vicino, funziona },
    viste: {
      trattamento: { gruppo: 'trattamento', dentro: true, largo: 28, basso: 20.5, giro: 72, alto: 10, punto: [0, 0, 13.2], etichette: [
        ['Raggio laser', faccia([SP[0], 21.4]), [0.02, 0.09]], ['Lente a contatto', faccia([5.6, 18.6]), [-0.06, -0.08]], ['Specchio', faccia([-7.0, 17.7]), [0.12, 0.08]], ['Trabecolato', faccia(bersaglio), [0.1, -0.11]], ['Cornea', faccia([-3.2, 12.2]), [0.17, 0.06]], ['Iride', faccia([-3.9, 9.3]), [0.2, -0.03]]] },
      spot: { gruppo: 'spot', largo: 17, basso: 14.4, giro: 0, alto: 0, punto: [0, 0, 9], anima: animaSpot, etichette: [
        ['Spot del laser', pose[18], [0.15, -0.05]], ['Trabecolato, in trasparenza', suGlobo(11.25, TH, 200), [-0.2, 0.05]], ['Iride', nelPiano([3.9, 9.45], 150), [-0.24, -0.06]], ['Pupilla', nelPiano([0.9, 9.3], -40), [0.27, 0.08]]] },
      vicino: { ...zona, gruppo: 'vicino', largo: 1.9, basso: 1.15, giro: -62, alto: 44, punto: [...suGlobo(11.15, TH, 0)], anima: animaColpo, etichette: [
        ['Raggio laser', nelPiano([5.35, 9.62], 0), [-0.14, 0.12]], ['Cellule con pigmento', suGlobo(11.25, 0.572, 0.05), [-0.1, -0.17]], ['Canale di Schlemm', suGlobo(RC + 0.04, TH + 0.008, 0.2), [0.12, -0.15]], ['Sclera', suGlobo(11.7, TH + 0.02, 0.2), [0.08, -0.03]]] },
      funziona: { ...zona, gruppo: 'funziona', flussi: [[-0.6, vena[0]], [-2, vena[1]], [-5, vena[0]], [-7, vena[1]]].map(([f, q]) => via(f, q)), etichette: [
        ['Trabecolato', suGlobo(11.24, 0.576, 0.2), [-0.05, -0.2]], ['Canale di Schlemm', suGlobo(RC + 0.04, TH + 0.008, 0.2), [0.13, -0.14]], ['Verso le vene', vena[0].getPoint(0.22), [0.17, 0.02]], ['Cornea', suGlobo(11.65, 0.49, 0.2), [-0.06, 0.12]], ['Camera anteriore', suGlobo(10.75, 0.5, 0), [-0.12, 0.12]]] },
    },
  };
}

// Profilo dell'iride infittito, così si può incurvare; GOBBA = di quanto si sposta in avanti nell'angolo chiuso
export const irideFitta = prof => prof.uvea.flatMap((a, i, p) => { const b = p[(i + 1) % p.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12)); return a[1] > 8.6 && b[1] > 8.6 && a[0] < 6.2 && b[0] < 6.2 ? Array.from({ length: k }, (_, j) => j).map(j => [a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]) : [a]; });
const GOBBA = [[2.1, -0.2], [2.9, 0.2], [3.7, 0.62], [4.5, 0.86], [5.1, 0.82], [5.5, 0.68], [5.7, 0.55], [5.85, 0.4], [5.95, 0.29], [6.07, 0.17], [6.17, 0]];
export const irideChiusa = (fitto, q = 1) => fitto.map(([u, z]) => z > 8.55 && u < 6.17 ? [u, z + q * interpola(GOBBA, u) * (u > 5.6 && z < 8.75 ? 1 - 0.9 * liscio((u - 5.6) / 0.27) : 1)] : [u, z]);

export function iridotomia(_, occhio, prof) {
  const F = 120, UC = 4.9, RF = 0.25, faccia = q => nelPiano(q, F), ROSSO = 0xff5a4a;   // ore 11, foro di mezzo millimetro
  const fitto = irideFitta(prof), chiusa = irideChiusa(fitto);

  const taglia = (p, x, v) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], ia = v * (a[0] - x) <= 0, ib = v * (b[0] - x) <= 0, m = () => { const t = (x - a[0]) / (b[0] - a[0]); return [x, a[1] + (b[1] - a[1]) * t]; }; return ia ? (ib ? [b] : [m()]) : ib ? [m(), b] : []; });
  const quota = (p, dietro, u) => { const [a, b] = p.map((q, i) => [q, p[(i + 1) % p.length]]).find(([q, w]) => (dietro ? q[0] > u && w[0] <= u : q[0] <= u && w[0] > u) && q[1] > 8.6 && w[1] > 8.6); return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); };
  // iride forata: anello intero tranne uno spicchio, dove la toppa va dal bordo irregolare del foro al rettangolo intorno
  const LU = 0.5, GR = 7, orlo = a => RF * (1 + 0.1 * Math.sin(3 * a + 1) + 0.06 * Math.sin(5 * a));
  function forata(p, m, mezza) {
    const punto = (a, b, c) => { const g = mezza ? Math.PI * b : 2 * Math.PI * b, x = Math.cos(g), y = Math.sin(g), k = 1 / Math.max(Math.abs(x), Math.abs(y)), r = orlo(g), W = rad(GR) * UC, u = UC + x * (r + (k * LU - r) * a), l = y * (r + (k * W - r) * a); return nelPiano([u, quota(p, c, u)], F + (l / UC) * 180 / Math.PI); };
    const g = [], fine = F + GR, ini = mezza ? F : F - GR, giro = mezza ? 390 : 480 - GR;
    g.push(pezzo(cassa(punto, 10, 64), m), ...[taglia(p, UC - LU, 1), taglia(p, UC + LU, -1)].map(q => pezzo(rotazione(q, ini, fine, 12, 'guscio'), m)), pezzo(rotazione(p, fine, giro, 110, 'guscio'), m));
    if (mezza) g.push(...[taglia(p, UC - orlo(Math.PI), 1), taglia(p, UC + orlo(0), -1)].map(q => fetta(q, F, m)), fetta(p, 390, m));
    return g;
  }
  // faccia del taglio, un velo più avanti del tessuto per non sfarfallare
  function fetta(q, g, m) { const o = pezzo(rotazione(q, g, g, 1, 'facce'), m); o.position.copy(nelPiano([0.004, 0], g === F ? F - 90 : 480)); return o; }
  function scena(profilo, foro, intero) {
    const o = occhio(intero ? null : [F - 90, F], true), m = TESSUTI.uvea();
    o.remove(o.getObjectByName('uvea'));
    o.add(...(foro ? forata(profilo, m, !intero) : [pezzo(rotazione(profilo, F, 390, 110, 'guscio'), m), ...(intero ? [] : [F, 390].map(g => fetta(profilo, g, m)))]));
    if (!intero) o.add(trabecolato(F, 390));
    return o;
  }

  // ── Lente con il bottone che concentra il raggio sulla periferia dell'iride ──
  const fuori = prof.cornea.slice(0, prof.cornea.findIndex(q => q[0] >= 5.45) + 1).map(([u, z]) => [u, z + 0.07]);
  const lenteP = [...fuori, [5.9, 10.56], [6.6, 10.12], [7.1, 10.3], [7.1, 14.2], [0, 14.2]];
  const UB = 4.5, RB = 2.5, HB = 1.0, RS = (RB * RB + HB * HB) / 2 / HB;
  const bottone = (() => { const pos = [], idx = [], na = 16, nb = 40; for (let i = 0; i <= na; i++) for (let k = 0; k <= nb; k++) { const r = RB * i / na, a = Math.PI * k / nb, z = Math.sqrt(RS * RS - r * r) - RS + HB; pos.push(...nelPiano([UB + r * Math.cos(a), 14.2 + z], F).addScaledVector(nelPiano([1, 0], F + 90), r * Math.sin(a))); if (i && k) { const j = i * (nb + 1) + k; idx.push(j, j - 1, j - nb - 1, j - 1, j - nb - 2, j - nb - 1); } } return geo(pos, null, idx); })();
  const bottoneP = [...serie(-RB, RB, 24).map(r => [UB + r, 14.2 + Math.sqrt(RS * RS - r * r) - RS + HB])];
  const fuoco = [UC, quota(chiusa, 0, UC)], cima = 14.95;
  const lente = [pezzo(rotazione(lenteP, F, 390, 72, 'guscio'), vetro({ opacity: 0.16 }), 5), pezzo(rotazione(lenteP, F, F, 1, 'facce'), vetro({ opacity: 0.22 }), 4), pezzo(rotazione(lenteP, 390, 390, 1, 'facce'), vetro({ opacity: 0.12 }), 4), pezzo(bottone, vetro({ opacity: 0.4 }), 6), pezzo(rotazione(bottoneP, F, F, 1, 'facce'), vetro({ opacity: 0.4 }), 5)];
  const raggio = [tratto(faccia([UC, 18.6]), faccia([UC, cima]), 0.95, 0.95, luceM(ROSSO, 0.26)), tratto(faccia([UC, cima]), faccia(fuoco), 0.95, 0.05, luceM(ROSSO, 0.42))];
  const lampo = [alone(0.95, 0xffb27a, 0.95, sulTaglio(fuoco, F, 0.02)), alone(0.32, 0xffffff, 1, sulTaglio(fuoco, F, 0.026))];
  const animaLampo = t => { const e = t > 3.001 ? Math.exp(-((t * 0.7) % 1) * 5) : 0.85; raggio[0].material.opacity = 0.12 + 0.22 * e; raggio[1].material.opacity = 0.18 + 0.36 * e; lampo.forEach(l => { l.material.opacity = 0.1 + 0.9 * e; }); };

  // ── Palpebra superiore, in trasparenza: copre il foro ──
  const palpebra = (() => { const pos = [], idx = [], bordo = [], na = 40, nb = 80, R = 13.45, su = (x, y) => new Vector3(x, y, Math.sqrt(Math.max(0, R * R - x * x - y * y)));
    for (let i = 0; i <= nb; i++) { const x = -10.4 + 20.8 * i / nb, y0 = 3.55 - 0.052 * x * x, y1 = Math.sqrt(12.6 ** 2 - x * x); bordo.push(su(x, y0)); for (let k = 0; k <= na; k++) { pos.push(...su(x, y0 + (y1 - y0) * k / na)); if (i && k) { const j = i * (na + 1) + k; idx.push(j, j - 1, j - na - 1, j - 1, j - na - 2, j - na - 1); } } }
    return [pezzo(geo(pos, null, idx), new MeshPhysicalMaterial({ color: 0xe3b09a, roughness: 0.6, transparent: true, opacity: 0.3, depthWrite: false, side: DoubleSide }), 7), pezzo(new TubeGeometry(new CatmullRomCurve3(bordo), 120, 0.16, 10), new MeshPhysicalMaterial({ color: 0xd99a86, roughness: 0.5, transparent: true, opacity: 0.8 }), 8)]; })();

  // dietro il foro è buio, come nella pupilla
  const fondo = pezzo(new CircleGeometry(0.42, 32), new MeshBasicMaterial({ color: 0x080606 })); fondo.position.copy(faccia([UC, 8.6]));

  // ── Percorsi del liquido ──
  const f = (q, d = 0) => nelPiano(q, F + d), giu = [[6.0, 7.35], [5.45, 8.15]];
  const fermo = [2, 7, 12, 18].map(d => ({ n: 16, v: 0.05, r: 0.05, punti: [f(giu[1], d), f([5.2, 8.75], d), f([4.6, 9.05], d + 1), f([3.9, 8.95], d + 1)], largo: [0.08, 0.2, 0.36, 0.3] }));
  const passa = [2, 5, 9].map((d, i) => ({ n: 22, v: 0.09, r: 0.05, punti: [f(giu[1], d), f([5.05, 8.45], d * 0.7 + 0.6), f([UC, 8.72], 1.5), f([UC, 9.05], 1.4), f([UC, 9.4], 1.4), f([4.9, 9.85], 2), f([5.35, 9.75], 2.5 + i), f([5.75, 9.5], 3 + i), f(P(11.25, TH), 3 + i)], largo: [0.08, 0.14, 0.08, 0.07, 0.09, 0.2, 0.14, 0.06, 0.02] }));
  const pupilla = [3, 12].map(d => ({ n: 16, v: 0.06, r: 0.045, punti: [f([4.4, 8.4], d), f([3.2, 8.75], d), f([2.0, 8.98], d), f([1.7, 9.5], d), f([2.6, 10.3], d), f([4.2, 10.1], d), f([5.5, 9.6], d)], largo: [0.08, 0.08, 0.05, 0.14, 0.35, 0.3, 0.06] }));
  const vista = { dentro: true, largo: 9.2, basso: 6.0, giro: 46, alto: 36, punto: [...faccia([4.3, 9.9])] };
  const uvea = prof.uvea;
  return {
    gruppi: { prima: scena(chiusa, false), trattamento: insieme(scena(chiusa, false), lente, raggio, lampo), dopo: scena(fitto, true), foro: insieme(pupillaNera(scena(fitto, true, true)), fondo, palpebra) },
    viste: {
      prima: { ...vista, gruppo: 'prima', flussi: fermo, etichette: [
        ['Angolo chiuso', faccia([5.78, 9.62]), [-0.02, -0.15]], ['Iride spinta in avanti', faccia([4.3, quota(chiusa, 0, 4.3) - 0.1]), [-0.2, -0.02]], ['Liquido bloccato', faccia([4.7, 8.9]), [0.18, 0.04]], ['Cornea', faccia([3.0, 12.2]), [-0.1, 0.06]], ['Cristallino', faccia([2.2, 7.6]), [0.1, 0.05]]] },
      trattamento: { ...vista, gruppo: 'trattamento', largo: 14.5, basso: 10, giro: 52, anima: animaLampo, punto: [...faccia([3.9, 12.4])], etichette: [
        ['Raggio laser', faccia([UC, 17.0]), [-0.15, -0.02]], ['Lente a contatto', faccia([1.4, 13.8]), [-0.13, 0.05]], ['Iride', faccia([3.4, quota(chiusa, 0, 3.4) - 0.15]), [-0.05, 0.16]], ['Punto di fuoco', faccia(fuoco), [0.19, 0.03]]] },
      dopo: { ...vista, gruppo: 'dopo', flussi: [...passa, ...pupilla], etichette: [
        ['Angolo aperto', faccia([5.72, 9.45]), [-0.02, -0.17]], ['Foro nell\u2019iride', faccia([UC, 9.0]), [0.19, 0.03]], ['Iride', faccia([3.4, 9.3]), [-0.2, -0.02]], ['Cornea', faccia([3.0, 12.2]), [-0.1, 0.06]], ['Cristallino', faccia([2.2, 7.6]), [0.1, 0.05]]] },
      foro: { gruppo: 'foro', largo: 14.5, basso: 10.4, giro: 0, alto: 0, punto: [0, 1.6, 9], etichette: [
        ['Foro dell\u2019iridotomia', nelPiano([UC + 0.24, 9.3], F + 3.5), [-0.19, -0.05]], ['Palpebra superiore', new Vector3(3.6, 4.6, 12.1), [0.2, -0.05]], ['Iride', nelPiano([3.9, 9.45], 215), [-0.2, 0.05]], ['Pupilla', nelPiano([1.0, 9.3], -40), [0.27, 0.07]]] },
    },
  };
}

export function ciclo(_, occhio, prof) {
  const TP = LIMBUS + 0.1, [UP, ZP] = P(12, TP), ORO = 0xffb23e;                       // fibra a 1,2 mm dal limbus
  // ── G-Probe: base curva che poggia sulla sclera, collo, corpo trasparente e impugnatura; manico parallelo all'asse ──
  // asse della sonda = z locale; x locale = verso dietro (lontano dalla cornea), y = di lato
  const SEZ = [[0, 1.12, 2.3, 2.5], [0.55, 1.12, 2.25, 2.45], [1.6, 1.1, 1.5, 1.7], [3.2, 1.15, 1.2, 1.25], [5.4, 1.35, 1.35, 1.4], [8.4, 2.5, 2.5, 2.5], [13, 2.6, 2.6, 2.6]];
  const misura = (h, k) => interpola(SEZ.map(s => [s[0], s[k]]), h);
  const appoggio = (x, y) => Math.sqrt(12.03 ** 2 - (UP + x) ** 2 - y * y) - ZP;
  const pSonda = (h, a) => { const c = Math.cos(a), s = Math.sin(a), e = 1 - 0.35 * (1 - liscio(h / 3)), q = v => Math.sign(v) * Math.abs(v) ** e, x = q(c) * misura(h, c < 0 ? 1 : 2), y = q(s) * misura(h, 3); return [x, y, h + appoggio(x, y) * (1 - liscio(h / 4.5))]; };
  function sonda(mezza) {
    const A = mezza ? [0, Math.PI] : [0, 2 * Math.PI], nh = 70, na = 64, pos = [], idx = [], g = new Group(), H = 13;
    const alt = i => H * (i / nh) ** 1.5;
    for (let i = 0; i <= nh; i++) for (let k = 0; k <= na; k++) { pos.push(...pSonda(alt(i), A[0] + (A[1] - A[0]) * k / na)); if (i && k) { const j = i * (na + 1) + k; idx.push(j, j - 1, j - na - 1, j - 1, j - na - 2, j - na - 1); } }
    const corpo = o => new MeshPhysicalMaterial({ color: 0xa9cde6, roughness: 0.18, clearcoat: 0.7, transparent: true, opacity: 0.42, depthWrite: false, side: DoubleSide, ...o });
    g.add(pezzo(geo(pos, null, idx), corpo(), 5));
    // fondo che poggia sull'occhio
    const fp = [], fi = []; for (let i = 0; i <= 10; i++) for (let k = 0; k <= na; k++) { const [x, y] = pSonda(0, A[0] + (A[1] - A[0]) * k / na), q = i / 10; fp.push(x * q, y * q, appoggio(x * q, y * q)); if (i && k) { const j = i * (na + 1) + k; fi.push(j, j - 1, j - na - 1, j - 1, j - na - 2, j - na - 1); } }
    g.add(pezzo(geo(fp, null, fi), corpo({ opacity: 0.3 }), 4));
    if (mezza) { const p = [], q = []; for (let i = 0; i <= nh; i++) { const a = pSonda(alt(i), 0), b = pSonda(alt(i), Math.PI); for (let k = 0; k <= 12; k++) { const x = a[0] + (b[0] - a[0]) * k / 12, z = i ? a[2] + (b[2] - a[2]) * k / 12 : appoggio(x, 0); p.push(x, 0, z); if (i && k) { const j = i * 13 + k; q.push(j, j - 1, j - 13, j - 1, j - 14, j - 13); } } } g.add(pezzo(geo(p, null, q), corpo({ opacity: 0.5, color: 0xc4def0 }), 4)); }
    const giro = mezza ? Math.PI : 2 * Math.PI, cil = (r, a, b, m, o = 0) => pezzo(new CylinderGeometry(r, r, b - a, 40, 1, false, mezza ? -Math.PI / 2 + Math.PI / 2 : 0, giro).rotateX(Math.PI / 2).rotateZ(mezza ? Math.PI / 2 : 0).translate(0, 0, (a + b) / 2), m, o);
    g.add(pezzo(new CylinderGeometry(0.3, 0.3, 13, 28).rotateX(Math.PI / 2).translate(0, 0, 6.5 + 0.0), new MeshStandardMaterial({ color: 0xf0b64a, roughness: 0.35, emissive: 0x7a4a08 })));
    const nero = new MeshStandardMaterial({ color: 0x242b35, roughness: 0.55 });
    for (let i = 0; i < 16; i++) g.add(pezzo(new CylinderGeometry(i % 2 ? 2.62 : 2.8, i % 2 ? 2.62 : 2.8, 0.9, 48).rotateX(Math.PI / 2).translate(0, 0, 13.4 + i * 0.9), nero));
    return g;
  }
  const inPosa = (g, fi) => { const x = nelPiano([1, 0], fi), z = new Vector3(0, 0, 1); g.applyMatrix4(new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z).setPosition(nelPiano([UP, ZP], fi))); return g; };

  // ── I 40 punti: due archi da 20, liberi intorno a ore 3 e ore 9 ──
  const PUNTI = [0, 180].flatMap(b => serie(15, 165, 19).map(a => a + b)).map(a => 180 - a);
  const corpoCiliare = () => pezzo(velo(() => 0.03, [0.545, 0.76], [0, 360], 6, 180), luceM(0x8a4a30, 0.3), 2);
  const segno = (fi, acceso) => { const m = fi2 => terna(12.05, TP, fi2); return insieme([[0.42, acceso ? 0xffc65a : 0xe89a2c, 0.95, 0], [0.2, 0xfff3d0, 1, 0.012]].map(([r, c, op, h]) => { const o = pezzo(new CircleGeometry(r, 28), luceM(c, op), 3 + h); o.applyMatrix4(m(fi).multiply(new Matrix4().makeTranslation(0, 0, h))); return o; })); };
  const segni = PUNTI.map(fi => segno(fi)), contorno = [];
  const animaPunti = t => { const k = t > 3.001 ? ((t - 3) / 10 % 1.4) * 40 : 99; segni.forEach((s, i) => { s.children[0].material.opacity = i <= k ? 0.95 : 0.12; s.children[1].material.opacity = i <= k ? 1 : 0; }); };
  const intero = () => pupillaNera(occhio(null, true));
  const fatti = 7, POS = PUNTI[fatti];

  // ── In sezione: la luce attraversa la sclera e arriva al corpo ciliare ──
  const F = 90, faccia = q => nelPiano(q, F), centro = [UP - 0.05, 8.25];
  const cono = [pezzo(new CylinderGeometry(0.3, 0.62, 1.75, 32, 1, true).rotateX(Math.PI / 2), luceM(ORO, 0.5), 7)]; cono[0].position.copy(faccia([UP, ZP - 0.875]));
  const conoP = pezzo(geo([[UP - 0.3, ZP], [UP + 0.3, ZP], [UP - 0.62, ZP - 1.75], [UP + 0.62, ZP - 1.75]].flatMap(q => [...faccia(q).add(new Vector3(0.015, 0, 0))]), null, [0, 1, 2, 1, 3, 2]), luceM(0xffd27a, 0.55), 7);
  const caldo = [alone(1.35, ORO, 0.95, sulTaglio(centro, F, 0.03)), alone(0.55, 0xfffbe6, 1, sulTaglio(centro, F, 0.036))];
  const animaLuce = t => { const e = t > 3.001 ? 0.5 + 0.5 * Math.sin(t * 1.8) : 1; cono[0].material.opacity = 0.2 + 0.3 * e; conoP.material.opacity = 0.25 + 0.35 * e; caldo.forEach(c => { c.material.opacity = 0.45 + 0.55 * e; }); };
  const spicchio = () => occhio([0, 90], true);

  // ── Dopo: le zone trattate sono più chiare e il liquido prodotto è poco ──
  const chiaro = [alone(0.68, 0xffeedd, 1, sulTaglio([UP - 0.12, 8.2], F, 0.02)), alone(0.6, 0xffeedd, 0.8, sulTaglio([UP - 0.12, 8.2], F, 0.024))];
  const poco = [4, 14, 26].map(d => ({ n: 5, v: 0.06, r: 0.07, punti: [[5.5, 8.2], [4.4, 8.45], [3.2, 8.78], [2.0, 9.0], [1.6, 9.6], [2.8, 10.4], [4.4, 10.1], [5.6, 9.6], P(11.25, TH)].map(q => nelPiano(q, F + d)), largo: [0.08, 0.08, 0.07, 0.05, 0.15, 0.35, 0.3, 0.06, 0.02] }));
  return {
    gruppi: {
      sonda: insieme(intero(), corpoCiliare(), PUNTI.slice(0, fatti).map(fi => segno(fi)), inPosa(sonda(false), POS)),
      punti: insieme(intero(), corpoCiliare(), segni),
      energia: insieme(spicchio(), trabecolato(90, 360), inPosa(sonda(true), F), cono, conoP, caldo),
      dopo: insieme(spicchio(), trabecolato(90, 360), chiaro),
    },
    viste: {
      sonda: { gruppo: 'sonda', largo: 27, basso: 19, giro: -38, alto: 26, punto: [-1.5, 3.2, 12.5], etichette: [
        ['Sonda laser', nelPiano([UP + 1.6, ZP + 7], POS), [0.02, -0.19]], ['Fibra ottica', nelPiano([UP, ZP + 3.2], POS), [-0.16, -0.12]], ['Punti già trattati', suGlobo(12.06, TP, PUNTI[2]), [-0.17, 0.05]], ['Cornea', suGlobo(13.0, 0.18, 300), [0.16, 0.06]]] },
      punti: { gruppo: 'punti', largo: 20, basso: 16.6, giro: 0, alto: 0, punto: [0, 0, 9], anima: animaPunti, etichette: [
        ['Punti trattati', suGlobo(12.06, TP, PUNTI[14]), [0.17, -0.05]], ['Zona risparmiata', suGlobo(12.05, TP, 0), [0.17, 0.02]], ['Zona risparmiata', suGlobo(12.05, TP, 180), [-0.17, 0.02]], ['Corpo ciliare, sotto la sclera', suGlobo(12.05, 0.72, 215), [-0.17, 0.07]]] },
      energia: { gruppo: 'energia', dentro: true, largo: 13, basso: 8.4, giro: 66, alto: 14, punto: [0, 6.3, 10.2], anima: animaLuce, etichette: [
        ['Sonda laser', faccia([UP + 1.5, ZP + 2.4]), [-0.06, -0.12]], ['Fibra ottica', faccia([UP, ZP + 3.6]), [-0.13, 0.12]], ['Corpo ciliare', faccia([UP + 0.2, 8.0]), [0.17, 0.05]], ['Sclera', suGlobo(11.65, LIMBUS + 0.38, 90), [0.1, -0.09]], ['Iride', faccia([4.2, 9.2]), [0.13, 0.13]], ['Cornea', faccia([3.6, 11.9]), [-0.13, 0.06]]] },
      dopo: { gruppo: 'dopo', dentro: true, largo: 11.5, basso: 7.4, giro: 60, alto: 16, punto: [0, 5.7, 9.4], flussi: poco, etichette: [
        ['Corpo ciliare trattato', faccia([UP - 0.12, 8.2]), [0.19, 0.06]], ['Meno liquido prodotto', faccia([4.7, 8.5]), [0.21, 0.13]], ['Camera anteriore', faccia([2.6, 10.8]), [-0.17, 0.08]], ['Sclera', suGlobo(11.65, LIMBUS + 0.26, 90), [-0.12, -0.06]], ['Trabecolato', faccia(P(11.25, TH)), [-0.17, -0.02]]] },
    },
  };
}
