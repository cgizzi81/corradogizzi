// Che cosa mostra ogni visore: pezzi, inquadrature, etichette e percorsi del liquido. Misure in mm.
// Anatomia e posizione degli impianti seguono le sezioni dei depliant (figure-brochure/sorgente/*-sagittale.mjs).
import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, MeshBasicMaterial, DoubleSide, TubeGeometry, CylinderGeometry, CircleGeometry, TorusGeometry, CatmullRomCurve3, Vector3, Quaternion, EdgesGeometry, BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial } from 'three';
import { LIMBUS, suGlobo, nelPiano, terna, rotazione, velo, facciaVelo, curva, piega, rad, cassa } from './forme.js';
import { TESSUTI } from './occhio.js';

const sc = (R, th) => [R * Math.sin(th), R * Math.cos(th)], CY = -13.05;
const da = ([u, v]) => [u, v - CY];                       // dai fogli dei depliant (v dall'apice corneale)
const V = (...p) => new Vector3(...p);
const gamma = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const liscio = x => { const e = Math.max(0, Math.min(1, x)); return e * e * (3 - 2 * e); };

const gelatina = () => new MeshPhysicalMaterial({ color: 0xd9962c, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, side: DoubleSide });
const polimero = () => new MeshPhysicalMaterial({ color: 0xbfdbe6, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15, side: DoubleSide, transparent: true, opacity: 0.86 });
const titanio = () => new MeshStandardMaterial({ color: 0xc3c9d0, metalness: 0.85, roughness: 0.34, side: DoubleSide });
const liquido = () => new MeshPhysicalMaterial({ color: 0x2f9fd6, roughness: 0.15, transparent: true, opacity: 0.62, depthWrite: false });
const inTrasparenza = (color, opacity) => new MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });

const pezzo = (g, m, ordine = 0) => { const o = new Mesh(g, m); o.renderOrder = ordine; return o; };
// spigoli appena accennati: su un materiale chiaro e uniforme i rilievi non si leggerebbero
const spigoli = (g, ang = 28) => new LineSegments(new EdgesGeometry(g, ang), new LineBasicMaterial({ color: 0x3f6d86, transparent: true, opacity: 0.55 }));
const insieme = (...p) => { const g = new Group(); g.add(...p.filter(Boolean)); return g; };
const inPiedi = g => { g.rotation.x = -Math.PI / 2; return g; };       // dagli assi CAD (z in alto) a quelli della scena (y in alto)

// ── XEN63 e Preserflo: un tubicino con bozza filtrante ────────────────────
function conBozza({ geo, L, r, punti, bozza, solleva, materiale, occhio }) {
  const FI = 90, c = curva(punti, FI);
  const largh = (f, t) => rad(f - FI) * 12 * Math.sin(t);
  const h = (t, f) => {
    const x = t - LIMBUS, l = largh(f, t), s = 1 - ((x - bozza.th) / bozza.w) ** 2 - (l / bozza.lato) ** 2;
    return Math.max(s > 0 ? bozza.h * s ** bozza.esp : 0, solleva(x) * Math.exp(-((l / 0.55) ** 2)));
  };
  const arco = [LIMBUS + 0.02, LIMBUS + 1.25], mezzo = [FI, 200], sopra = (t, f) => h(t, f) + 0.14 * liscio((t - LIMBUS) / 0.05);
  const aperto = pezzo(piega(geo.aperto, c, FI, L), materiale());
  const parziale = new CatmullRomCurve3(gamma(0, 1, 60).map(k => c.getPointAt(k * L / c.getLength())));
  const nellOcchio = insieme(occhio([0, 90]), aperto, pezzo(new TubeGeometry(parziale, 80, r * 0.97, 12), liquido(), 1),
    pezzo(velo((t, f) => h(t, f) + 0.02, arco, mezzo, 90, 70), TESSUTI.acqua(), 2), pezzo(facciaVelo(h, arco, FI, 120), Object.assign(TESSUTI.acqua(), { opacity: 0.55 }), 2),
    pezzo(velo(sopra, arco, mezzo, 90, 70), TESSUTI.congiuntiva(), 3), pezzo(facciaVelo(sopra, arco, FI, 120, t => h(t, FI) + 0.01), Object.assign(TESSUTI.congiuntiva(), { opacity: 0.85 }), 3));
  // camera anteriore → tubicino → bozza, dove il liquido si allarga
  const coda = Math.atan2(parziale.getPoint(1).y, parziale.getPoint(1).z), lungo = gamma(0, 1, 8).map(k => parziale.getPointAt(k));
  const flussi = [-1, 0, 1].map(k => ({
    n: 26, v: 0.11, r: 0.045,
    punti: [nelPiano(da([1.2, -2.5]), 90).add(V(-0.8 * k, 0, 0)), nelPiano(da([2.8, -2.75]), 90), ...lungo,
      suGlobo(12.3, coda + 0.08, 93 + 6 * (k + 1)), suGlobo(12.35, coda + 0.2, 98 + 14 * (k + 1)), suGlobo(12.2, coda + 0.3, 102 + 18 * (k + 1))],
    largo: [0.9, 0.3, ...lungo.map(() => 0.006), 0.12, 0.3, 0.45],
  }));
  return { nellOcchio, flussi, curva: parziale, h };
}

function xen63(geo, occhio) {
  const L = 6, R = 0.085, r = 0.0315, x = L / 2, USCITA = 2 / 12, FINE = USCITA + 0.25;
  const I = sc(11.3, 0.5336 + 0.025), U = sc(12.02, LIMBUS + USCITA), m = Math.hypot(U[0] - I[0], U[1] - I[1]);
  const su = k => [I[0] + (U[0] - I[0]) * k / m, I[1] + (U[1] - I[1]) * k / m];
  const punti = [su(-1), su(-0.5), I, su(m * 0.5), su(m - 0.15), sc(12.11, LIMBUS + USCITA + 0.035), ...gamma(USCITA + 0.08, 0.9, 16).map(t => sc(12.11, LIMBUS + t))];
  const o = conBozza({ geo, L, r, punti, materiale: gelatina, occhio, bozza: { th: FINE + 0.06, w: 0.34, h: 0.75, esp: 0.9, lato: 4.6 },
    solleva: t => t < USCITA - 0.08 || t > FINE + 0.05 ? 0 : 0.24 * liscio((t - USCITA + 0.08) / 0.11) });
  const acqua = pezzo(new CylinderGeometry(r * 0.97, r * 0.97, L, 40).rotateZ(Math.PI / 2), liquido(), 1);
  return {
    gruppi: { intero: inPiedi(insieme(pezzo(geo.intero, gelatina()))), aperto: insieme(inPiedi(insieme(pezzo(geo.aperto, gelatina()))), acqua), occhio: o.nellOcchio },
    viste: {
      intero: { gruppo: 'intero', largo: 5.9, basso: 1.5, giro: 38, alto: 20, punto: [0.55, -0.05, 0],
        quote: [[[-x, -0.2, 0], [x, -0.2, 0], [0, 0.06, 0]]], etichette: [['6 mm', [0, -0.32, 0]]] },
      estremita: { gruppo: 'intero', largo: 0.52, basso: 0.42, giro: 58, alto: 14, punto: [x - 0.02, 0, 0],
        quote: [[[x, R + 0.035, -R], [x, R + 0.035, R], [0, 0.01, 0]], [[x, -R - 0.035, -r], [x, -R - 0.035, r], [0, 0.01, 0]]],
        guide: [[[x, 0, -R], [x, R + 0.035, -R]], [[x, 0, R], [x, R + 0.035, R]], [[x + 0.001, 0, -r], [x + 0.001, -R - 0.035, -r]], [[x + 0.001, 0, r], [x + 0.001, -R - 0.035, r]]],
        etichette: [['Diametro 0,17 mm', [x, R + 0.057, 0]], ['Lume 0,063 mm', [x, -R - 0.057, 0]]] },
      interno: { gruppo: 'aperto', largo: 1.05, basso: 0.4, giro: 24, alto: 36, punto: [x - 0.42, 0, 0],
        flussi: [{ n: 150, v: 0.045, r: 0.0034, punti: [V(-x, 0, 0), V(x, 0, 0)], largo: [r * 0.86, r * 0.86] }] },
      occhio: { gruppo: 'occhio', largo: 17, basso: 12.4, giro: 60, alto: 18, punto: [0, 7, 7.6], flussi: o.flussi, etichette: [
        ['XEN63', o.curva.getPointAt(0.72), [-0.02, -0.16]], ['Bozza filtrante', suGlobo(12.65, LIMBUS + 0.5, 91), [0.13, -0.12]],
        ['Camera anteriore', nelPiano(da([1.8, -2]), 90), [-0.17, 0.05]], ['Cornea', nelPiano(da([3.6, -0.9]), 90), [-0.12, -0.03]],
        ['Iride', nelPiano(da([3.4, -3.8]), 90), [0.1, 0.14]], ['Sclera', suGlobo(11.65, LIMBUS + 0.85, 90), [0.09, 0.1]]] },
    },
  };
}

function preserflo(geo, occhio) {
  const L = 8.5, R = 0.175, r = 0.035, x = L / 2, dietro = x - 4.4, FINE = 0.64;
  const punti = [...[[4.62, -3.2], [5.4, -3.45], [6.17, -3.7], [6.9, -3.93], [7.3, -4.06]].map(da), sc(11.74, LIMBUS + 0.2), sc(11.9, LIMBUS + 0.242), sc(12.1, LIMBUS + 0.29), sc(12.18, LIMBUS + 0.35),
    ...gamma(0.42, 1.1, 14).map(t => sc(12.19, LIMBUS + t))];
  const o = conBozza({ geo, L, r, punti, materiale: polimero, occhio, bozza: { th: FINE + 0.05, w: 0.42, h: 0.95, esp: 0.9, lato: 5.2 },
    solleva: t => t < 0.17 || t > FINE + 0.06 ? 0 : 0.4 * liscio((t - 0.17) / 0.13) });
  const acqua = pezzo(new CylinderGeometry(r * 0.97, r * 0.97, L - 0.4, 40).rotateZ(Math.PI / 2).translate(0.2, 0, 0), liquido(), 1);
  return {
    gruppi: { intero: inPiedi(insieme(pezzo(geo.intero, polimero()), spigoli(geo.intero))), aperto: insieme(inPiedi(insieme(pezzo(geo.aperto, polimero()), spigoli(geo.aperto))), acqua), occhio: o.nellOcchio },
    viste: {
      intero: { gruppo: 'intero', largo: 9, basso: 3, giro: 32, alto: 28, punto: [0.6, -0.1, 0],
        quote: [[[-x, -0.35, 0.3], [x, -0.35, 0.3], [0, 0.09, 0]]], etichette: [['8,5 mm', [0.4, -0.6, 0.3]]] },
      alette: { gruppo: 'intero', largo: 2.6, basso: 1.7, giro: 28, alto: 52, punto: [dietro - 0.45, 0, 0],
        quote: [[[dietro + 0.25, 0, -0.55], [dietro + 0.25, 0, 0.55], [0.06, 0, 0]]], guide: [[[dietro - 0.19, 0, -0.55], [dietro + 0.25, 0, -0.55]], [[dietro - 0.19, 0, 0.55], [dietro + 0.25, 0, 0.55]]],
        etichette: [['1,1 mm', [dietro + 0.25, 0, 0.55], [0.06, 0.04]]] },
      interno: { gruppo: 'aperto', largo: 1.7, basso: 0.75, giro: 30, alto: 34, punto: [x - 0.6, 0, 0],
        flussi: [{ n: 190, v: 0.045, r: 0.0042, punti: [V(-x + 0.4, 0, 0), V(x, 0, 0)], largo: [r * 0.86, r * 0.86] }],
        etichette: [['Lume 0,07 mm', [x - 0.35, 0, 0.02], [-0.02, 0.2]], ['Diametro 0,35 mm', [x - 0.25, R * 0.9, -0.05], [0.0, -0.16]]] },
      occhio: { gruppo: 'occhio', largo: 18, basso: 13.4, giro: 60, alto: 18, punto: [0, 7.3, 7], flussi: o.flussi, etichette: [
        ['Preserflo', o.curva.getPointAt(0.78), [-0.03, -0.17]], ['Alette nella sclera', o.curva.getPointAt(0.43), [-0.17, -0.13]], ['Bozza filtrante', suGlobo(12.85, LIMBUS + 0.75, 91), [0.12, -0.08]],
        ['Camera anteriore', nelPiano(da([1.8, -2]), 90), [-0.17, 0.05]], ['Cornea', nelPiano(da([3.6, -0.9]), 90), [-0.12, 0]],
        ['Iride', nelPiano(da([3.4, -3.8]), 90), [0.09, 0.13]], ['Sclera', suGlobo(11.65, LIMBUS + 1.0, 90), [0.08, 0.1]]] },
    },
  };
}

// ── PAUL: tubo in camera anteriore, piatto sotto i muscoli retti ──────────
function paul(geo, occhio) {
  const FI = 45, P0 = 10 / 12, mm = 1 / 12, RT = 0.2335, r = 0.0635, silicone = polimero;
  const piatto = pezzo(geo.piatto, silicone()), m = terna(12.01, LIMBUS + P0 + 8 * mm, FI);
  // celletta: il vano nel blocco anteriore in cui sbocca il tubo, visto in trasparenza (coordinate del CAD)
  const celletta = () => {
    const v = (R, x, y) => { const t = Math.asin(x / 12.45); return V(R * Math.sin(t), y, R * Math.cos(t) - 12); }, S = 0.3, n = 6;
    const xs = gamma(-5.9, -5.03, n), an = [[12.28, -S], [12.62, -S], [12.62, S], [12.28, S]], riga = [], P = [];
    const quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < n; i++) an.forEach(([R, y], k) => { const [R2, y2] = an[(k + 1) % 4], a = v(R, xs[i], y), b = v(R, xs[i + 1], y); riga.push(a, b); quad(a, b, v(R2, xs[i + 1], y2), v(R2, xs[i], y2)); });
    for (const x of [xs[0], xs[n]]) { const c = an.map(([R, y]) => v(R, x, y)); c.forEach((q, k) => riga.push(q, c[(k + 1) % 4])); quad(...c); }
    const o = new LineSegments(new BufferGeometry().setFromPoints(riga), new LineBasicMaterial({ color: 0x0f5c86, transparent: true, depthTest: false }));
    o.renderOrder = 7;
    return insieme(pezzo(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(P, 3)), Object.assign(inTrasparenza(0x2f9fd6, 0.16), { side: DoubleSide }), 6), o);
  };
  piatto.add(spigoli(geo.piatto, 24), celletta());
  piatto.applyMatrix4(m);
  // il tubo entra nell'occhio allo sperone sclerale e corre radente al piano dell'iride; fuori emerge dalla sclera
  // circa 1,8 mm dietro il limbus
  const FUORI = 0.15, I = [4.1, 9.836], U = [7.4, 9.45], su = k => [I[0] + (U[0] - I[0]) * k, I[1] + (U[1] - I[1]) * k];
  const c = curva([I, su(0.25), su(0.5), su(0.75), su(0.93), sc(12.12, LIMBUS + FUORI + 0.04), sc(12.24, LIMBUS + FUORI + 0.1), ...gamma(FUORI + 0.17, P0 + 2.07 * mm, 9).map(t => sc(12.27 + 0.18 * liscio((t - P0 + 0.03) / 0.12), LIMBUS + t))], FI);
  // la punta in camera anteriore è tagliata obliqua, con l'apertura rivolta in avanti, verso la cornea
  const t0 = c.getTangentAt(0), P0T = c.getPointAt(0), avanti = V(0, 0, 1).addScaledVector(t0, -t0.z).normalize(), LUNGA = 1.6;
  const bisello = g => { const p = g.attributes.position, v = new Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = v.clone().sub(P0T), s = q.dot(t0); if (s < LUNGA) p.setXYZ(i, ...v.addScaledVector(t0, (RT + q.dot(avanti)) * 1.2 * (1 - Math.max(0, s) / LUNGA))); } g.computeVertexNormals(); return g; };
  const tubo = insieme(pezzo(bisello(new TubeGeometry(c, 120, RT, 24)), silicone()));
  const disco = (R, arretra) => { const o = giraSu(new Mesh(new CircleGeometry(R, 32)), P0T, t0); o.updateMatrix(); return bisello(o.geometry.applyMatrix4(o.matrix)).translate(...t0.clone().multiplyScalar(-arretra)); };
  const giraSu = (o, p, t) => { o.position.copy(p); o.quaternion.copy(new Quaternion().setFromUnitVectors(V(0, 0, 1), t)); return o; };
  tubo.add(pezzo(disco(RT, 0), silicone()), pezzo(disco(r, 0.008), new MeshBasicMaterial({ color: 0x1b3f55, side: DoubleSide })));
  const dove = t => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const k = (a + b) / 2, p = c.getPointAt(k); if (Math.acos(p.z / p.length()) < t) a = k; else b = k; } return a; };
  const filo = new MeshStandardMaterial({ color: 0x24324d, roughness: 0.6 }), kLeg = dove(LIMBUS + 0.5);
  tubo.add(giraSu(pezzo(new TorusGeometry(RT + 0.02, 0.055, 10, 28), filo), c.getPointAt(kLeg), c.getTangentAt(kLeg)));   // una legatura di solito basta

  const lato = (f, t) => rad(f - FI) * 12 * Math.sin(t);
  // innesto (patch): una lamina di spessore uniforme, dai bordi netti, dal limbus in dietro. Segue la superficie
  // dell'occhio e fa rilievo solo dove il tubo è già fuori dalla sclera
  const SPESSO = 0.4, LARGO = 2.4, colmo = gamma(0, 1, 160).map(k => { const p = c.getPointAt(k), R = p.length(); return [Math.acos(p.z / R), Math.max(0, R + RT - 12)]; });
  const sulTubo = t => { const i = Math.max(1, colmo.findIndex(q => q[0] >= t)), [a, b] = [colmo[i - 1], colmo[i]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))); };
  const patch = (l0, l1) => pezzo(cassa((a, b, alto) => {
    const t = LIMBUS - 0.044 + 0.47 * a, l = l0 + (l1 - l0) * b, sotto = 0.19 * Math.max(0, 0.525 - t) / 0.057 + sulTubo(t) * Math.exp(-((l / 0.46) ** 4));
    return suGlobo(12.005 + sotto + alto * SPESSO, t, FI + l / (12 * Math.sin(t)) * 180 / Math.PI);
  }, 70, 70), new MeshPhysicalMaterial({ color: 0xcfa968, roughness: 0.75, side: DoubleSide }));
  // liquido raccolto intorno al piatto, dentro la capsula
  const hL = (t, f) => { const x = t - LIMBUS, s = 1 - ((x - P0 - 0.66) / 0.8) ** 2 - (lato(f, t) / 11.9) ** 2; return s > 0 ? 1.55 * s ** 0.45 : 0; };
  const capsula = velo(hL, [LIMBUS + P0 - 0.14, LIMBUS + P0 + 1.46], [-18, 108], 90, 110);
  // muscoli retti: nastri che passano sopra le ali del piatto
  const muscolo = (fi, d0, w) => {
    const a = LIMBUS + d0 * mm, z = LIMBUS + 24 * mm;
    const g = velo(t => 0.12 + 1.45 * liscio((t - a - 0.05) / 0.3), [a, z], [-1, 1], 40, 16), P = g.attributes.position;
    for (let i = 0, k = 0; i <= 40; i++) for (let j = 0; j <= 16; j++, k++) {
      const t = a + (z - a) * i / 40, q = -1 + j / 8;
      P.setXYZ(k, ...suGlobo(12 + (0.12 + 1.45 * liscio((t - a - 0.05) / 0.3)) + 0.25 * (1 - q * q), t, fi + q * w / (12 * Math.sin(t)) * 180 / Math.PI));
    }
    g.computeVertexNormals();
    return pezzo(g, new MeshPhysicalMaterial({ color: 0xb5594a, roughness: 0.7, side: DoubleSide, transparent: true, opacity: 0.72 }), 4);
  };
  const nellOcchio = insieme(occhio(null), piatto, tubo, patch(-LARGO, LARGO), pezzo(capsula, Object.assign(TESSUTI.acqua(), { opacity: 0.26 }), 3), muscolo(90, 7.7, 4.7), muscolo(0, 6.9, 4.4));
  // la punta in sezione lungo il tubo; tutto ruotato di 45° così il taglio è verticale, come negli altri dispositivi
  const inSezione = insieme(occhio([-45, 45], true), tubo.clone(), patch(0, LARGO));
  inSezione.rotation.z = rad(90 - FI);
  const dritto = p => p.clone().applyAxisAngle(V(0, 0, 1), rad(90 - FI));
  const lungo = gamma(0, 1, 14).map(k => c.getPointAt(k)), P = (s, l) => suGlobo(12.75, LIMBUS + P0 + s * mm, FI + l / (12 * Math.sin(LIMBUS + P0 + s * mm)) * 180 / Math.PI);
  const flussi = [-1, -0.4, 0.4, 1].map(k => ({ n: 24, v: 0.085, r: 0.085, sopra: true,
    punti: [nelPiano(da([1.0, -2.3]), FI).add(V(-k, k, 0)), nelPiano(da([3, -2.8]), FI), ...lungo, P(5, k * 2), P(8, k * 5), P(10, k * 7.5)], largo: [0.8, 0.25, ...lungo.map(() => 0.02), 0.3, 0.8, 1.2] }));

  // vista da vicino: silicone più trasparente, con la ripcord che corre nel tubo, attraversa la celletta ed esce sul piatto
  const asse = [[-18, -5.8], [-14.2, -5.3], [-10.7, -4.05], [-7.699, -2.216], [-6.33, -1.279], [-5.9, -1.037]].map(([x, z]) => V(x, z, 0));
  const sulPiatto = (x, y, R) => V(x, Math.sqrt(R * R - x * x - y * y) - 12, -y);
  const ripcord = [...asse, sulPiatto(-5.4, 0, 12.45), sulPiatto(-4.85, 0, 12.44), sulPiatto(-4.2, 0.05, 12.41), sulPiatto(-3, 0.45, 12.36), sulPiatto(-1.5, 1.4, 12.36), sulPiatto(-0.2, 2.6, 12.44), sulPiatto(0.9, 3.8, 12.56), sulPiatto(1.9, 5.2, 12.56), sulPiatto(2.7, 6.8, 12.56)];
  const chiaro = o => Object.assign(silicone(), { opacity: o, depthWrite: false });
  const vicino = insieme(inPiedi(insieme(pezzo(geo.tubo, chiaro(0.42), 1), pezzo(geo.piatto, chiaro(0.5), 2), spigoli(geo.piatto, 24), celletta())),
    pezzo(new TubeGeometry(new CatmullRomCurve3(ripcord, false, 'centripetal'), 260, 0.045, 10), new MeshStandardMaterial({ color: 0x1d4f9c, roughness: 0.4 })));
  const goccia = [{ n: 46, v: 0.07, r: 0.032, sopra: true, punti: [...asse.slice(2), sulPiatto(-5.6, 0, 12.45), sulPiatto(-5.15, 0, 12.45), sulPiatto(-4.8, 0, 12.44), sulPiatto(-4.1, 0, 12.45), sulPiatto(-2.6, 0, 12.45), sulPiatto(-0.8, 0, 12.45)], largo: [0.05, 0.05, 0.05, 0.05, 0.14, 0.16, 0.14, 0.35, 0.9, 1.5] }];
  const fine = V(-18.0, -5.8, 0), mezzaLarg = gamma(-10.95, 10.95, 24).map(l => [8.35 - 8 + 0.1, 0.9 - 12.6 + 12.6 * Math.cos(l / 12), 12.6 * Math.sin(l / 12)]);
  return {
    gruppi: { intero: inPiedi(insieme(pezzo(geo.piatto, silicone()), spigoli(geo.piatto, 24), pezzo(geo.tubo, silicone()), celletta())), vicino, punta: inSezione, occhio: nellOcchio },
    viste: {
      intero: { gruppo: 'intero', largo: 29, basso: 16, giro: -30, alto: 50, punto: [-4.4, -2.6, 0], archi: [mezzaLarg],
        etichette: [['Piatto: largo 21,9 mm', [0.45, 0.9, 0], [0.03, -0.17]], ['Tubo', [-13, -4.95, 0], [-0.05, -0.1]], ['Celletta', [-5.35, -0.76, 0], [0.1, 0.2]]] },
      davanti: { gruppo: 'vicino', largo: 7.2, basso: 5.2, giro: 24, alto: 60, punto: [-5.3, -0.75, 0.1], flussi: goccia,
        etichette: [['Celletta', sulPiatto(-5.35, -0.3, 12.62), [0.1, 0.2]], ['Blocco anteriore', sulPiatto(-6.2, -1.35, 12.95), [-0.1, 0.13]], ['Ripcord', ripcord[9], [0.14, 0.05]], ['Tubo', asse[3], [-0.02, -0.14]], ['Foro per la sutura', [-5.64, -0.95, -2.94], [0.17, -0.05]]] },
      tubo: { gruppo: 'intero', largo: 1.5, basso: 1.15, giro: -58, alto: 12, punto: [-17.95, -5.82, 0],
        quote: [[[fine.x, fine.y + 0.33, -RT], [fine.x, fine.y + 0.33, RT], [0, 0.03, 0]], [[fine.x, fine.y - 0.33, -r], [fine.x, fine.y - 0.33, r], [0, 0.03, 0]]],
        guide: [[[fine.x, fine.y, -RT], [fine.x, fine.y + 0.33, -RT]], [[fine.x, fine.y, RT], [fine.x, fine.y + 0.33, RT]], [[fine.x - 0.01, fine.y, -r], [fine.x - 0.01, fine.y - 0.33, -r]], [[fine.x - 0.01, fine.y, r], [fine.x - 0.01, fine.y - 0.33, r]]],
        etichette: [['Diametro 0,467 mm', [fine.x, fine.y + 0.4, 0]], ['Lume 0,127 mm', [fine.x, fine.y - 0.4, 0]]] },
      punta: { gruppo: 'punta', largo: 10.5, basso: 7.4, giro: 62, alto: 16, punto: [0, 6.5, 9.6], etichette: [
        ['Punta obliqua del tubo', dritto(P0T).addScaledVector(dritto(t0), RT * 1.2), [-0.2, 0.05]], ['Sperone sclerale', suGlobo(11.33, 0.585, 90), [0.12, 0.17]], ['Innesto (patch)', suGlobo(12.2, LIMBUS + 0.08, 90), [-0.17, -0.1]],
        ['Tubo', dritto(c.getPointAt(dove(LIMBUS + 0.3))), [0.1, -0.08]], ['Iride', nelPiano(da([3.0, -3.75]), 90), [-0.05, 0.16]], ['Cornea', nelPiano(da([3.6, -0.9]), 90), [-0.12, 0.0]], ['Sclera', suGlobo(11.65, LIMBUS + 0.42, 90), [0.12, 0.06]]] },
      occhio: { gruppo: 'occhio', largo: 30, basso: 24.5, giro: 62, alto: 33, punto: [0.6, 0.8, 0.3], flussi, etichette: [
        ['Piatto', suGlobo(12.5, LIMBUS + P0 + 9 * mm, 47), [0.16, -0.1]], ['Tubo', c.getPointAt(dove(LIMBUS + 0.62)), [0.03, 0.12]], ['Innesto (patch)', suGlobo(12.9, LIMBUS + 0.24, 45), [-0.13, -0.15]],
        ['Legatura', c.getPointAt(kLeg).multiplyScalar(1.02), [-0.06, -0.17]], ['Muscolo retto superiore', suGlobo(12.9, LIMBUS + 0.85, 90), [-0.13, -0.05]], ['Muscolo retto laterale', suGlobo(12.9, LIMBUS + 0.85, 0), [0.07, 0.14]], ['Cornea', suGlobo(13, 0.15, 250), [-0.13, 0.08]]] },
    },
  };
}

// ── iStent inject W: due stent fra camera anteriore e canale di Schlemm ───
function istent(geo, occhio) {
  const TH = 0.556, R0 = 11.2 - 0.104, RC = 11.375, secondo = -60;
  const stent = fi => { const o = pezzo(geo.intero, titanio()); o.applyMatrix4(terna(R0, TH, fi)); return o; };
  const rett = (R1, R2, a, b) => [sc(R1, a), sc(R2, a), sc(R2, b), sc(R1, b)];
  const ellisse = Array.from({ length: 24 }, (_, i) => { const a = i / 12 * Math.PI, dR = 0.075 * Math.cos(a), dt = 0.155 / RC * Math.sin(a); return sc(RC + dR, TH + dt); });
  const trabecolato = pezzo(rotazione(rett(11.2, 11.302, 0.5365, 0.579), 90, 360, 120), new MeshPhysicalMaterial({ color: 0xc98f3e, roughness: 0.8, side: DoubleSide }));
  const canale = pezzo(rotazione(ellisse, -86, 0.04, 80), inTrasparenza(0x4db8e6, 0.24), 6);
  const bocca = pezzo(rotazione(ellisse, -0.6, 0.06, 1), new MeshBasicMaterial({ color: 0x1f6f96, side: DoubleSide }), 0);
  const collettore = fi => new CatmullRomCurve3([suGlobo(RC, TH, fi), suGlobo(11.62, TH + 0.012, fi - 1), suGlobo(11.85, TH + 0.045, fi + 0.6), suGlobo(12.05, TH + 0.085, fi - 0.6), suGlobo(12.07, TH + 0.17, fi + 1)]);
  const col = [-9, -30, -44, -76].map(collettore);
  const nellOcchio = insieme(occhio([0, 90], true), trabecolato, bocca, canale, stent(0.05), stent(secondo), ...col.map(q => pezzo(new TubeGeometry(q, 30, 0.045, 10), inTrasparenza(0x4db8e6, 0.42), 6)));
  const via = (fi, verso, q) => {
    const ax = R => suGlobo(R, TH, fi), arrivo = q.getPoint(0), f1 = Math.atan2(arrivo.y, arrivo.x) * 180 / Math.PI;
    return { punti: [suGlobo(9.4, TH - 0.12, fi), ax(10.6), ax(R0), ax(11.25), ax(RC), ...gamma(0.12, 1, 5).map(k => suGlobo(RC, TH, fi + (f1 - fi) * k)), ...gamma(0.25, 1, 4).map(k => q.getPoint(k))],
      largo: [0.7, 0.16, 0.03, 0.03, 0.04, ...Array(6).fill(0.045), ...Array(5).fill(0.02)] };
  };
  const vie = [via(0, -1, col[0]), via(0, -1, col[1]), via(secondo, 1, col[2]), via(secondo, -1, col[3])];
  const nota = R => suGlobo(R, TH, 0);
  const acqua = pezzo(new CylinderGeometry(0.0385, 0.0385, 0.36, 40).translate(0, 0.18, 0), liquido(), 1), z = 0.26;
  const laterali = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => ({ n: 16, v: 0.2, r: 0.0042, punti: [V(0, -0.06, 0), V(0, 0.1, 0), V(a * 0.01, 0.22, b * 0.01), V(a * 0.06, z, b * 0.06), V(a * 0.15, z + 0.01, b * 0.15)], largo: [0.05, 0.026, 0.024, 0.01, 0.02] }));
  return {
    gruppi: { intero: inPiedi(insieme(pezzo(geo.intero, titanio()))), aperto: insieme(inPiedi(insieme(pezzo(geo.aperto, titanio()))), acqua), occhio: nellOcchio },
    viste: {
      intero: { gruppo: 'intero', largo: 0.8, basso: 0.62, giro: 24, alto: 16, punto: [0, 0.165, 0],
        quote: [[[-0.27, 0, 0], [-0.27, 0.36, 0], [0.012, 0, 0]], [[-0.18, -0.06, 0.1], [0.18, -0.06, 0.1], [0, 0.012, 0]]],
        etichette: [['0,36 mm', [-0.27, 0.18, 0], [-0.075, 0]], ['0,36 mm', [0, -0.09, 0.1]]] },
      interno: { gruppo: 'aperto', largo: 0.8, basso: 0.66, giro: 45, alto: 14, punto: [0, 0.18, 0], flussi: [...laterali, { n: 40, v: 0.2, r: 0.0042, punti: [V(0, -0.06, 0), V(0, 0.1, 0), V(0, 0.36, 0), V(0, 0.44, 0)], largo: [0.05, 0.03, 0.03, 0.05] }],
        etichette: [['Ingresso', [0.0, 0.01, 0.03], [-0.16, 0.05]], ['Uscita centrale', [0, 0.37, 0], [0.12, -0.05]], ['Quattro uscite laterali', [0.1, z, 0], [0.16, -0.02]]] },
      occhio: { gruppo: 'occhio', largo: 19, basso: 13, giro: 34, alto: 30, punto: [2.4, -0.6, 8], flussi: vie.map(v => ({ ...v, n: 26, v: 0.09, r: 0.055, sopra: true })), etichette: [
        ['Primo stent', nota(11.2), [0.12, -0.1]], ['Secondo stent', suGlobo(11.15, TH, secondo), [0.13, 0.05]], ['Canale di Schlemm', suGlobo(RC, TH, -28), [0.13, 0.0]],
        ['Cornea', suGlobo(13, 0.12, 200), [-0.13, -0.07]], ['Iride', nelPiano(da([3.6, -3.8]), 0), [-0.2, -0.14]], ['Cristallino', nelPiano(da([1.4, -5.5]), 0), [0.02, -0.17]]] },
      vicino: { gruppo: 'occhio', largo: 2.1, basso: 1.3, giro: 20, alto: 52, punto: [...nota(11.32)], flussi: vie.map(v => ({ ...v, n: 60, v: 0.05, r: 0.013, sopra: true })), etichette: [
        ['iStent inject W', nota(11.12), [-0.13, -0.13]], ['Trabecolato', suGlobo(11.24, 0.576, 0.2), [-0.05, -0.2]], ['Canale di Schlemm', suGlobo(RC + 0.04, TH + 0.008, 0.2), [0.13, -0.14]],
        ['Sclera', suGlobo(11.8, TH + 0.03, 0.2), [0.08, -0.06]], ['Cornea', suGlobo(11.65, 0.49, 0.2), [-0.06, 0.12]], ['Camera anteriore', suGlobo(10.75, 0.5, 0), [-0.12, 0.12]]] },
    },
  };
}

export const DISPOSITIVI = { xen63, preserflo, paul, istent };
