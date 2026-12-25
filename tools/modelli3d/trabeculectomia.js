// Trabeculectomia: qui non c'è un dispositivo ma l'occhio stesso, con sportello sclerale, sclerostomia,
// iridectomia e tre suture rilasciabili. Disposizione di sportello e suture dalle foto intraoperatorie
// (sportello circa 5 x 2,5 mm, due rilasciabili agli angoli e una al centro). Misure in mm.
import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, DoubleSide, TubeGeometry, CatmullRomCurve3, Vector3, Matrix4, LineSegments, LineBasicMaterial, BufferGeometry } from 'three';
import { LIMBUS, suGlobo, nelPiano, rotazione, velo, facciaVelo, geo, rad } from './forme.js';
import { TESSUTI, chiudi } from './occhio.js';

const P = (R, t) => [R * Math.sin(t), R * Math.cos(t)];
const liscio = x => { const e = Math.max(0, Math.min(1, x)); return e * e * (3 - 2 * e); };
const serie = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const pezzo = (g, m, ordine = 0) => { const o = new Mesh(g, m); o.renderOrder = ordine; return o; };
const insieme = (...p) => { const g = new Group(); g.add(...p.flat(9).filter(Boolean)); return g; };

const F = 20.5, H = 4.6;                                  // mezza larghezza (gradi) di sportello e sclerostomia
const A = 0.545, B = 0.579, Z = 0.752, LETTO = 11.62;     // cerniera, fine della sclerostomia, bordo posteriore; raggio del letto
const RIF = 0.64;

// Le fette fra due meridiani si allargano verso dietro: questa deformazione rende lo sportello rettangolare
function squadra(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = Math.hypot(x, y), th = Math.atan2(u, z), d = Math.atan2(-x, y) * 180 / Math.PI, a = Math.abs(d);
    if (a > 50 || a < 1e-9 || th > 1.1) continue;
    const w = 1 + (Math.sin(RIF) / Math.sin(Math.max(0.5, Math.min(0.78, th))) - 1) * (1 - liscio((th - 0.78) / 0.3)) * liscio((u - 3) / 2);
    const e = rad(90 + Math.sign(d) * (a <= F ? a * w : F * w + (a - F) * (50 - F * w) / (50 - F)));
    p.setX(i, u * Math.cos(e)); p.setY(i, u * Math.sin(e));
  }
  return g;
}

const lato = (l, y) => suGlobo(1, LIMBUS + y / 12, 90 - l / (12 * Math.sin(LIMBUS + y / 12)) * 180 / Math.PI);

export function trabeculectomia(_, occhio, prof) {
  // raggio della superficie (cornea davanti al limbus, sclera dietro)
  const esterno = prof.cornea.slice(0, prof.cornea.findIndex(q => q[0] > 5.45) + 1).map(([u, z]) => [Math.atan2(u, z), Math.hypot(u, z)]);
  esterno.push([LIMBUS, 12.0]);
  const raggio = t => { if (t >= LIMBUS) return 12; const i = Math.max(1, esterno.findIndex(q => q[0] >= t)), [a, b] = [esterno[i - 1], esterno[i]]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); };
  // punto a l mm di lato e y mm dietro il limbus, sollevato di h
  const su = (l, y, h = 0) => lato(l, y).multiplyScalar(raggio(LIMBUS + y / 12) + h);

  // ── Sclera con lo sportello: profilo intero, scavato (letto) e forato (sclerostomia) ──
  const s = chiudi(prof.sclera), th = q => Math.atan2(q[0], q[1]), fondo = s.findIndex(q => q[0] < 1e-6 && q[1] < 0);
  const fuori = s.slice(0, fondo + 1), dentro = s.slice(fondo + 1), arco = (R, a, b, n) => serie(a, b, n).map(t => P(R, t));
  const davanti = fuori.filter(q => th(q) < A - 0.004), dietro = fuori.filter(q => th(q) > Z + 0.004), giunto = dentro.filter(q => Math.hypot(...q) > 11.31);
  const interni = dentro.filter(q => Math.hypot(...q) <= 11.31);
  const scavato = [...davanti, P(12, A), ...arco(LETTO, A, Z, 10), P(12, Z), ...dietro, ...interni, ...giunto];
  const labbro = [...davanti, P(12, A), P(11.3, A), ...interni.filter(q => th(q) < A - 0.004), ...giunto];
  const resto = [...arco(LETTO, B, Z, 10), P(12, Z), ...dietro, ...interni.filter(q => th(q) > B + 0.004), P(11.3, B)];
  const sportello = [...arco(12, A, Z - 0.004, 12), ...arco(LETTO + 0.015, A, Z - 0.004, 12).reverse()];

  // ── Iride con l'iridectomia: si toglie una striscia in periferia ──
  const taglia = (p, x, verso) => p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length], ia = verso * (a[0] - x) <= 0, ib = verso * (b[0] - x) <= 0, m = () => { const t = (x - a[0]) / (b[0] - a[0]); return [x, a[1] + (b[1] - a[1]) * t]; };
    return ia ? (ib ? [b] : [m()]) : ib ? [m(), b] : [];
  });
  const IRI = 6.5, irideForata = [taglia(prof.uvea, 4.45, 1), taglia(prof.uvea, 5.3, -1)];

  const osso = () => new MeshPhysicalMaterial({ color: 0xf1e2d3, roughness: 0.55, side: DoubleSide });
  const fetta = (p, a, b, n, m) => pezzo(squadra(rotazione(p, a, b, n, 'guscio')), m);
  const parete = (p, f, m) => pezzo(squadra(rotazione(p, f, f, 1, 'facce')), m);
  // sezioni piene dello sportello e del foro: chiudono i fianchi dello scavo
  const vano = [...arco(12, A, Z, 12), ...arco(LETTO, A, Z, 12).reverse()], foro = [P(11.3, A), P(LETTO, A), P(LETTO, B), P(11.3, B)];

  // taglio: true = metà destra dell'occhio davanti rimossa (spicchio 0–90°)
  function tessuti(taglio) {
    const o = occhio(taglio ? [0, 90] : null, true), sc = TESSUTI.sclera(), uv = TESSUTI.uvea(), sx = taglio ? 90 : 90 - F;
    for (const n of ['sclera', 'uvea']) o.remove(o.getObjectByName(n));
    const lati = (h, f) => taglio ? [[90, 90 + h]] : [[90 - h, 90 + h]];
    for (const [a, b] of lati(H)) for (const p of [labbro, resto]) o.add(fetta(p, a, b, 8, sc));
    o.add(fetta(scavato, 90 + H, 90 + F, 12, sc));
    if (!taglio) o.add(fetta(scavato, 90 - F, 90 - H, 12, sc), fetta(s, 40, 90 - F, 16, sc));
    o.add(fetta(s, 90 + F, 140, 16, sc), pezzo(rotazione(s, 140, taglio ? 360 : 400, 56, 'guscio'), sc));
    o.add(parete(vano, 90 + F, sc), parete(foro, 90 + H, sc));
    if (taglio) o.add(...[labbro, resto].map(p => parete(p, 90, sc)), pezzo(rotazione(s, 360, 360, 1, 'facce'), sc));
    else { o.add(parete(vano, 90 - F, sc), parete(foro, 90 - H, sc)); o.getObjectByName('cristallino').material = new MeshPhysicalMaterial({ color: 0x15100e, roughness: 0.3 }); }
    for (const [a, b] of lati(IRI)) for (const p of irideForata) o.add(pezzo(rotazione(p, a, b, 8), uv));
    o.add(pezzo(rotazione(prof.uvea, 90 + IRI, taglio ? 360 : 450 - IRI, 90), uv));
    return { o, sx };
  }
  const cerniera = P(12, A);
  function lembo(gradi, taglio) {
    const g = squadra(rotazione(sportello, taglio ? 90 : 90 - F + 0.25, 90 + F - 0.25, taglio ? 16 : 32));
    const o = pezzo(g, osso());
    const m = new Matrix4().makeTranslation(0, ...cerniera).multiply(new Matrix4().makeRotationX(rad(gradi))).multiply(new Matrix4().makeTranslation(0, -cerniera[0], -cerniera[1]));
    return Object.assign(o, { matrixAutoUpdate: false, matrix: m });
  }
  // il letto scoperto, appena più rosato della sclera intorno
  const letto = () => { const m = new MeshPhysicalMaterial({ color: 0xdfa893, roughness: 0.6, side: DoubleSide }), h = () => LETTO - 11.992;
    return [[[B, Z], [90 - F, 90 + F], 32], [[A, B], [90 - F, 90 - H], 12], [[A, B], [90 + H, 90 + F], 12]].map(([t, f, n]) => pezzo(squadra(velo(h, t, f, 14, n)), m)); };
  // incisione: la linea sottile che segna i tre lati dello sportello
  const incisione = () => {
    const y0 = (A - LIMBUS) * 12, y1 = (Z - LIMBUS) * 12, l = 12 * Math.sin(RIF) * rad(F);
    const punti = [...serie(y0, y1, 12).map(y => su(-l, y, 0.012)), ...serie(-l, l, 24).map(x => su(x, y1, 0.012)), ...serie(y1, y0, 12).map(y => su(l, y, 0.012))];
    return pezzo(new TubeGeometry(new CatmullRomCurve3(punti, false, 'centripetal'), 120, 0.028, 6), new MeshStandardMaterial({ color: 0xa4574a, roughness: 0.8 }));
  };

  // ── Suture rilasciabili: cappio, tratto annodato sullo sportello, filo che entra nella cornea ──
  const nylon = o => new MeshStandardMaterial({ color: 0x171a22, roughness: 0.45, ...o });
  const tubo = (punti, r, m, n = 60) => pezzo(new TubeGeometry(new CatmullRomCurve3(punti, false, 'centripetal'), n, r, 7), m, m.transparent ? 6 : 0);
  function sutura({ da, a, giu, h = 0.05 }) {
    const m = nylon(), d = new Vector3(a[0] - da[0], a[1] - da[1], 0).normalize(), n = [-d.y, d.x], g = [];
    // due capi attorcigliati
    for (const k of [0, Math.PI]) g.push(tubo(serie(0, 1, 26).map(t => { const f = t * Math.PI * 7 + k; return su(da[0] + (a[0] - da[0]) * t + n[0] * 0.04 * Math.cos(f), da[1] + (a[1] - da[1]) * t + n[1] * 0.04 * Math.cos(f), h + 0.02 + 0.04 * Math.sin(f)); }), 0.034, m, 130));
    // cappio
    g.push(tubo(serie(0, 1, 16).map(t => { const f = t * 2 * Math.PI, v = 0.55 * (1 - Math.cos(f)), w = 0.2 * Math.sin(f) * (1 - Math.cos(f)) * 0.9; return su(da[0] - d.x * v + n[0] * w, da[1] - d.y * v + n[1] * w, h + 0.03 + 0.1 * (1 - Math.cos(f)) / 2); }), 0.026, m));
    g.push(tubo([a, ...giu].map(([l, y, k = 0]) => su(l, y, h * (1 - k) - 0.09 * k)), 0.026, m, 90));
    return g;
  }
  const SUTURE = [
    { da: [-2.75, 3.05], a: [-1.45, 1.45], giu: [[-1.15, 0.85], [-1.1, 0.1], [-1.3, -0.55], [-1.75, -1.1]] },
    { da: [2.75, 3.05], a: [1.45, 1.45], giu: [[1.15, 0.85], [1.1, 0.1], [1.3, -0.55], [1.75, -1.1]] },
    { da: [0, 3.35], a: [0, 1.5], giu: [[0.02, 0.8], [0.08, 0.1], [0.2, -0.6], [0.38, -1.15]] },
  ];
  // il tratto nascosto nello spessore della cornea, in trasparenza
  const nascosto = SUTURE.map(({ giu }, i) => { const [l, y] = giu.at(-1), v = [-1, 1, 1][i]; return tubo([su(l, y, -0.02), su(l + v * 0.32, y - 0.12, -0.2), su(l + v * 0.62, y + 0.3, -0.22), su(l + v * 0.72, y + 0.95, -0.1)], 0.022, nylon({ transparent: true, opacity: 0.45, depthTest: false }), 40); });
  const suture = () => insieme(SUTURE.map(sutura), nascosto.map(o => o.clone()));

  // ── Congiuntiva ──
  const congiuntiva = o => Object.assign(TESSUTI.congiuntiva(), o);
  // aperta al fornice: scoperta davanti allo sportello, con il margine ripiegato
  const LA = 4.6, YA = 5.7, apre = l => Math.abs(l) >= LA ? 0 : YA * (1 - Math.abs(l / LA) ** 2.6) ** 0.5;
  function aperta() {
    const pos = [], idx = [], nf = 220, nt = 26, orlo = [];
    for (let i = 0; i <= nf; i++) {
      const f = 90 + 360 * i / nf - 180, l0 = rad(f - 90) * 12 * Math.sin(0.66), t0 = LIMBUS + apre(l0) / 12;
      if (Math.abs(l0) < LA) orlo.push(suGlobo(12.16, t0, f));
      for (let k = 0; k <= nt; k++) { const t = t0 + (1.75 - t0) * k / nt; pos.push(...suGlobo(12.06 + 0.1 * liscio((t - LIMBUS) / 0.05), t, f)); if (i && k) { const j = i * (nt + 1) + k; idx.push(j, j - 1, j - nt - 1, j - 1, j - nt - 2, j - nt - 1); } }
    }
    return [pezzo(geo(pos, null, idx), congiuntiva({ opacity: 0.5 }), 3), pezzo(new TubeGeometry(new CatmullRomCurve3(orlo, false, 'centripetal'), 120, 0.17, 10), new MeshPhysicalMaterial({ color: 0xd98a7c, roughness: 0.4, side: DoubleSide }))];
  }
  // chiusa: ricopre tutto e si solleva appena dove passa il liquido
  const larga = (t, f) => { let d = ((f - 90 + 540) % 360) - 180; return rad(d) * 12 * Math.sin(t); };
  const gobba = (alt, thB, w, lt, esp) => (t, f) => { const v = 1 - ((t - LIMBUS - thB) / w) ** 2 - (larga(t, f) / lt) ** 2; return v > 0 ? alt * v ** esp : 0; };
  const bassa = gobba(0.42, 0.42, 0.4, 6.4, 1.2);
  const punti = () => [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map(l => tubo([su(l - 0.12, 0.55, 0.2), su(l, 0.15, 0.24), su(l + 0.1, -0.3, 0.03)], 0.024, nylon({ color: 0x4a3f5c }), 14));

  // ── Sezione: bozza ampia e posteriore, liquido sotto lo sportello ──
  const APRE = 3.6, bozza = gobba(1.35, 0.36, 0.42, 6.2, 0.6), arcoB = [LIMBUS + 0.02, LIMBUS + 0.95], mezzo = [90, 200];
  const sopra = (t, f) => { const l = larga(t, f), y = (t - LIMBUS) * 12, sp = y > 0.3 && y < 3 && Math.abs(l) < 2.8 ? 0.2 * liscio((y - 0.3) / 1) : 0; return Math.max(bozza(t, f), sp) + 0.14 * liscio((t - LIMBUS) / 0.05); };
  const gira = q => { const a = rad(APRE), [u, z] = [q[0] - cerniera[0], q[1] - cerniera[1]]; return [cerniera[0] + u * Math.cos(a) - z * Math.sin(a), cerniera[1] + u * Math.sin(a) + z * Math.cos(a)]; };
  const lama = [...arco(LETTO + 0.005, A, Z, 12), ...arco(LETTO + 0.01, A, Z - 0.004, 12).reverse().map(gira)];
  const pozzo = [P(11.28, A + 0.001), P(LETTO + 0.01, A + 0.001), P(LETTO + 0.01, B - 0.001), P(11.28, B - 0.001)];
  const faccia = q => nelPiano(q, 90);

  const acqua = o => Object.assign(TESSUTI.acqua(), o);
  const chiuso = tessuti(false).o, scoperto = tessuti(false).o, alzato = tessuti(false).o, taglio = tessuti(true).o;
  const uscita = gira(P(LETTO + 0.02, Z)), flussi = [0, 1, 2, 3].map(k => ({ n: 26, v: 0.1, r: 0.045, sopra: false,
    punti: [faccia([1.4, 10.9]).add(new Vector3(-0.7 * k, 0, 0)), faccia([3.6, 10.55]).add(new Vector3(-0.25 * k, 0, 0)), faccia([5.1, 10.0]), faccia(P(11.35, 0.562)), faccia(P(11.6, 0.566)), suGlobo(11.68, 0.62, 90 + 2 * k), suGlobo(11.71, 0.69, 90 + 4 * k), suGlobo(11.78, Z, 90 + 5 * k),
      suGlobo(12.35, Z + 0.05, 91 + 8 * k), suGlobo(12.6, Z + 0.13, 93 + 12 * k), suGlobo(12.4, Z + 0.24, 95 + 15 * k)], largo: [0.8, 0.35, 0.16, 0.1, 0.06, 0.03, 0.03, 0.05, 0.3, 0.5, 0.45] }));

  return {
    gruppi: {
      apertura: insieme(alzato, letto(), lembo(108, false), aperta()),
      sportello: insieme(scoperto, lembo(0, false), incisione(), suture(), aperta()),
      chiusura: insieme(chiuso, lembo(0, false), incisione(), suture(), pezzo(velo((t, f) => bassa(t, f) + 0.06 + 0.08 * liscio((t - LIMBUS) / 0.05), [LIMBUS - 0.012, 1.75], [-90, 270], 80, 180), congiuntiva({ opacity: 0.5 }), 3), punti()),
      occhio: insieme(taglio, lembo(APRE, true),
        pezzo(squadra(rotazione(lama, 90, 90 + F - 0.4, 14)), acqua({ opacity: 0.6 }), 2), pezzo(rotazione(pozzo, 90, 90 + H - 0.2, 4), acqua({ opacity: 0.6 }), 2),
        pezzo(velo((t, f) => bozza(t, f) + 0.02, arcoB, mezzo, 90, 70), TESSUTI.acqua(), 2), pezzo(facciaVelo(bozza, [Z, arcoB[1]], 90, 100), acqua({ opacity: 0.55 }), 2),
        pezzo(facciaVelo(bozza, [LIMBUS + 0.03, Z], 90, 60, t => t < A ? 0.01 : Math.tan(rad(APRE)) * (t - A) * 12 + 0.01), acqua({ opacity: 0.55 }), 2),
        pezzo(velo(sopra, arcoB, mezzo, 90, 70), TESSUTI.congiuntiva(), 3), pezzo(facciaVelo(sopra, arcoB, 90, 120, t => bozza(t, 90) + 0.01), congiuntiva({ opacity: 0.85 }), 3)),
    },
    viste: {
      apertura: { gruppo: 'apertura', largo: 13, basso: 10, giro: 16, alto: 52, punto: [0, 5.9, 10.0], etichette: [
        ['Sclerostomia', faccia(P(11.6, 0.562)), [0.16, 0.1]], ['Letto dello sportello', su(-1.6, 1.9, -0.35), [-0.17, -0.02]], ['Sportello sollevato', faccia([cerniera[0] - 0.45, cerniera[1] + 1.6]).add(new Vector3(-1.4, 0, 0)), [-0.15, 0.09]], ['Congiuntiva ripiegata', su(2.9, 4.95, 0.2), [0.12, -0.08]]] },
      sportello: { gruppo: 'sportello', largo: 13.5, basso: 10.6, giro: 0, alto: 46, punto: [0, 5.7, 10.0], etichette: [
        ['Suture rilasciabili', su(-2.1, 2.25, 0.08), [-0.17, -0.09]], ['Sportello sclerale', su(0.75, 2.0, 0.02), [0.19, -0.12]], ['Limbus', su(2.9, 0, 0.05), [0.14, 0.05]], ['Cornea', su(-1.6, -3.4, 0), [-0.13, 0.05]]] },
      chiusura: { gruppo: 'chiusura', largo: 17, basso: 13, giro: 0, alto: 40, punto: [0, 4.9, 8.6], etichette: [
        ['Congiuntiva richiusa', su(-3.4, 5.2, 0.3), [-0.12, -0.1]], ['Suture in trasparenza', su(2.1, 2.25, 0.08), [0.17, -0.1]], ['Punti al limbus', su(3.6, 0.15, 0.24), [0.12, 0.05]]] },
      occhio: { gruppo: 'occhio', largo: 16, basso: 12, giro: 60, alto: 18, punto: [0, 7.1, 8.8], flussi, etichette: [
        ['Bozza filtrante', suGlobo(13.35, LIMBUS + 0.36, 91), [0.13, -0.09]], ['Sportello sclerale', faccia(P(11.95, 0.66)), [-0.05, -0.2]], ['Sclerostomia', faccia(P(11.45, 0.562)), [-0.19, -0.13]],
        ['Camera anteriore', nelPiano([1.8, 11.0], 90), [-0.15, 0.03]], ['Iridectomia', nelPiano([4.9, 9.1], 90), [0.13, 0.13]], ['Sclera', suGlobo(11.65, LIMBUS + 0.85, 90), [0.09, 0.07]], ['Iride', nelPiano([3.2, 9.25], 90), [-0.02, 0.17]]] },
    },
  };
}
