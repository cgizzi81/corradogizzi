// Trabeculectomia: qui non c'è un dispositivo ma l'occhio stesso, con sportello sclerale, sclerostomia,
// iridectomia e tre suture rilasciabili. Disposizione delle suture dalle foto intraoperatorie; il resto dalle
// indicazioni di Corrado (25/12/2026): sportello 5 x 2 mm con i tagli laterali che si fermano prima del limbus,
// iridectomia triangolare fino alla radice dell'iride, quattro punti congiuntivali. Misure in mm.
import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, DoubleSide, TubeGeometry, CatmullRomCurve3, Vector3, SphereGeometry } from 'three';
import { LIMBUS, suGlobo, nelPiano, rotazione, velo, facciaVelo, geo, rad, cassa } from './forme.js';
import { TESSUTI, chiudi } from './occhio.js';

const P = (R, t) => [R * Math.sin(t), R * Math.cos(t)];
const liscio = x => { const e = Math.max(0, Math.min(1, x)); return e * e * (3 - 2 * e); };
const serie = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const pezzo = (g, m, ordine = 0) => { const o = new Mesh(g, m); o.renderOrder = ordine; return o; };
const insieme = (...p) => { const g = new Group(); g.add(...p.flat(9).filter(Boolean)); return g; };

const F = 20, H = 4.6;                                    // mezza larghezza (gradi) di sportello e sclerostomia
const A = 0.532, A1 = 0.549, B = 0.584, Z = 0.6807;       // cerniera al centro, sclerostomia (da, a), bordo posteriore a 2 mm dal limbus
const TAGLI = 0.75, LETTO = 11.72;                        // dove si fermano i tagli laterali (mm dietro il limbus); raggio del letto
const RIF = 0.64;

// Le fette fra due meridiani si allargano verso dietro: questa deformazione rende lo sportello rettangolare
function squadraPunto(v) {
  let { x, y, z } = v, u = Math.hypot(x, y), th = Math.atan2(u, z), d = Math.atan2(-x, y) * 180 / Math.PI, a = Math.abs(d);
  if (a > 50 || a < 1e-9 || th > 1.1) return v;
  // il bordo posteriore è un taglio dritto, non un arco parallelo al limbus: ai lati si va un po' più indietro
  const R = Math.hypot(u, z), dritto = Math.atan(Math.tan(Z) / Math.cos(rad(Math.min(a, F) * Math.sin(RIF) / Math.sin(Z)))) - Z;
  th += dritto * (1 - liscio((a - F) / 20)) * (th < Z ? liscio((th - 0.58) / (Z - 0.58)) : 1 - liscio((th - Z) / 0.35));
  u = R * Math.sin(th); z = R * Math.cos(th);
  const w = 1 + (Math.sin(RIF) / Math.sin(Math.max(0.5, Math.min(0.78, th))) - 1) * (1 - liscio((th - 0.78) / 0.3)) * liscio((u - 3) / 2);
  const e = rad(90 + Math.sign(d) * (a <= F ? a * w : F * w + (a - F) * (50 - F * w) / (50 - F)));
  return v.set(u * Math.cos(e), u * Math.sin(e), z);
}
function squadra(g) {
  const p = g.attributes.position, v = new Vector3();
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...squadraPunto(v.fromBufferAttribute(p, i)));
  return g;
}

// Un punto dello sportello: t = angolo dall'asse, d = gradi dal centro, R = raggio a sportello chiuso. La cerniera è
// tessuto continuo: lo sportello non si stacca, si piega. Al centro si apre fino al limbus, ai lati dalla fine dei tagli.
const cernieraA = d => A + (LIMBUS + TAGLI / 12 - A) * Math.abs(d / F) ** 4;
function sullembo(t, d, R, gradi, piega) {
  const chiuso = (q, r) => squadraPunto(suGlobo(r, q, 90 + d)), tc = cernieraA(d);
  if (!gradi || t <= tc) return chiuso(t, R);
  const o = chiuso(tc, 12), n = new Vector3(0, o.y, o.z).normalize(), e = new Vector3(0, n.z, -n.y);
  const lung = q => { const c = chiuso(q, 12); return Math.hypot(c.y - o.y, c.z - o.z); };
  const S = lung(t), fi = s => rad(gradi) * liscio(s / piega) - s / 12, p = o.clone(), K = 40;
  const avanza = (q, L) => { for (let i = 0; i < K; i++) { const f = fi((i + 0.5) * L / K); q.addScaledVector(e, Math.cos(f) * L / K).addScaledVector(n, Math.sin(f) * L / K); } return q; };
  avanza(p, S);
  const f = fi(S), h = R - 12;
  p.addScaledVector(e, -Math.sin(f) * h).addScaledVector(n, Math.cos(f) * h);
  // sollevato, il margine libero resta una linea dritta con gli angoli vivi, anche se la cerniera è curva
  if (gradi > 45 && Math.abs(d) > 1e-6) { const L = lung(Z); p.add(sullembo(Z, 0, 12, gradi, piega).sub(avanza(o.clone(), L)).setX(0).multiplyScalar((S / L) ** 1.3)); }
  return p.setX(chiuso(t, R).x);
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
  const labbro = [...davanti, P(12, A), P(LETTO, A), P(LETTO, A1), P(11.3, A1), ...interni.filter(q => th(q) < A1 - 0.004), ...giunto];
  const resto = [...arco(LETTO, B, Z, 10), P(12, Z), ...dietro, ...interni.filter(q => th(q) > B + 0.004), P(11.3, B)];

  // ── Iride con l'iridectomia: un triangolo con la base alla radice dell'iride e la punta verso la pupilla ──
  const taglia = (p, x, verso) => p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length], ia = verso * (a[0] - x) <= 0, ib = verso * (b[0] - x) <= 0, m = () => { const t = (x - a[0]) / (b[0] - a[0]); return [x, a[1] + (b[1] - a[1]) * t]; };
    return ia ? (ib ? [b] : [m()]) : ib ? [m(), b] : [];
  });
  const IRI = 9.5, PUNTA = 4.0, RADICE = 5.7, irideForata = [taglia(prof.uvea, PUNTA, 1), taglia(prof.uvea, RADICE, -1)];
  // faccia anteriore e posteriore dell'iride, fra la pupilla e la radice
  const quota = (dopo, u) => { const p = prof.uvea, [a, b] = p.map((q, i) => [q, p[(i + 1) % p.length]]).find(([q, w]) => (dopo ? q[0] <= u && w[0] > u : q[0] > u && w[0] <= u) && q[1] > 8.6 && w[1] > 8.6); return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); };
  const spicchio = verso => cassa((a, b, c) => { const u = PUNTA + (RADICE - PUNTA) * a * b; return nelPiano([u, quota(c, u)], 90 + verso * IRI * a); }, 16, 16);

  const fetta = (p, a, b, n, m) => pezzo(squadra(rotazione(p, a, b, n, 'guscio')), m);
  const parete = (p, f, m) => pezzo(squadra(rotazione(p, f, f, 1, 'facce')), m);
  // sezioni piene dello sportello e del foro: chiudono i fianchi dello scavo
  const vano = [...arco(12, A, Z, 12), ...arco(LETTO, A, Z, 12).reverse()], foro = [P(11.3, A1), P(LETTO, A1), P(LETTO, B), P(11.3, B)];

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
    else { o.add(parete(vano, 90 - F, sc), parete(foro, 90 - H, sc)); o.getObjectByName('cristallino').material = new MeshPhysicalMaterial({ color: 0x080606, roughness: 0.85 }); }
    for (const [a, b] of lati(IRI)) for (const p of irideForata) o.add(pezzo(rotazione(p, a, b, 16, 'guscio'), uv));
    o.add(...(taglio ? [1] : [1, -1]).map(v => pezzo(spicchio(v), uv)));
    o.add(pezzo(rotazione(prof.uvea, 90 + IRI, taglio ? 360 : 450 - IRI, 90, 'guscio'), uv));
    if (taglio) o.add(...irideForata.map(p => pezzo(rotazione(p, 90, 90, 1, 'facce'), uv)), pezzo(rotazione(prof.uvea, 360, 360, 1, 'facce'), uv));
    return { o, sx };
  }
  // stesso tessuto della sclera, così alla cerniera non si vede alcuno stacco
  // (le righe della maglia seguono la cerniera, che è curva; le toppe coprono le giunzioni fra i pezzi)
  const lungo = (a, d) => { const tc = cernieraA(d); return a < 0.1 ? A + (tc - A) * a * 10 : tc + (Z - tc) * ((a - 0.1) / 0.9) ** 1.6; };
  const toppa = (t, d) => pezzo(squadra(velo(() => 0.003, t, [90 + d[0], 90 + d[1]], 4, 40)), TESSUTI.sclera());
  const lembo = (gradi, taglio, piega = 0.2) => insieme(
    pezzo(cassa((a, b, c) => { const d = taglio ? F * b : F * (2 * b - 1); return sullembo(lungo(a, d), d, c ? 12 : LETTO, gradi, piega); }, 70, 60), TESSUTI.sclera()),
    toppa([A - 0.008, A + 0.002], [taglio ? 0 : -F, F]), (taglio ? [F] : [-F, F]).map(d => toppa([A - 0.004, LIMBUS + TAGLI / 12 - 0.002], [d - 0.25, d + 0.25])));
  // il letto scoperto, appena più rosato della sclera intorno
  const letto = () => { const m = new MeshPhysicalMaterial({ color: 0xdfa893, roughness: 0.6, side: DoubleSide }), h = () => LETTO - 11.992;
    return [[[B, Z], [90 - F, 90 + F], 32], [[A, A1], [90 - F, 90 + F], 32], [[A1, B], [90 - F, 90 - H], 12], [[A1, B], [90 + H, 90 + F], 12]].map(([t, f, n]) => pezzo(squadra(velo(h, t, f, 14, n)), m)); };
  // incisione: la linea sottile che segna i tre lati dello sportello
  const incisione = () => {
    const m = new MeshStandardMaterial({ color: 0xa4574a, roughness: 0.8 }), q = (t, d) => squadraPunto(suGlobo(12.012, t, 90 + d)), T = LIMBUS + TAGLI / 12;
    // tre tagli separati, così gli angoli restano vivi
    return insieme([-F, F].map(d => serie(T, Z, 12).map(t => q(t, d))).concat([serie(-F, F, 24).map(d => q(Z, d))]).map(c => pezzo(new TubeGeometry(new CatmullRomCurve3(c, false, 'centripetal'), 60, 0.028, 6), m)));
  };

  // ── Suture rilasciabili: cappio, tratto annodato sullo sportello, filo che passa nella cornea ──
  const nylon = o => new MeshStandardMaterial({ color: 0x171a22, roughness: 0.45, ...o });
  const tubo = (punti, r, m, n = 60) => pezzo(new TubeGeometry(new CatmullRomCurve3(punti, false, 'centripetal'), n, r, 7), m, m.transparent ? 6 : 0);
  const grigio = () => nylon({ transparent: true, opacity: 0.5, depthTest: false });
  // si vede in trasparenza solo dal davanti: girando l'occhio di spalle sparisce
  const davantiA = o => { const n = su(0, 0.3).normalize(); o.onBeforeRender = (_r, _s, cam) => { o.material.opacity = 0.5 * liscio(cam.position.clone().normalize().dot(n) / 0.3); }; return o; };
  // Il filo dopo i giri è un'unica curva. Dal capo libero corre nello spessore della cornea (chiaro), esce ESCE mm dietro
  // il limbus e da lì va in superficie (nero) allo sportello, dove è annodato (Corrado, 29/12/2026).
  const ESCE = 0.2;
  function sutura({ da, a, giu, verso: v, h = 0.05 }, coperta) {
    const m = nylon(), d = new Vector3(a[0] - da[0], a[1] - da[1], 0).normalize(), n = [-d.y, d.x], g = [];
    // due capi attorcigliati, che alle estremità si riuniscono: da una parte nel cappio, dall'altra nel filo
    const Q = h + 0.02, largo = t => 0.04 * liscio(Math.min(t, 1 - t) / 0.09);
    for (const k of [0, Math.PI]) g.push(tubo(serie(0, 1, 52).map(t => { const f = t * Math.PI * 7 + k, r = largo(t); return su(da[0] + (a[0] - da[0]) * t + n[0] * r * Math.cos(f), da[1] + (a[1] - da[1]) * t + n[1] * r * Math.cos(f), Q + r * Math.sin(f)); }), 0.032, m, 180));
    // cappio
    g.push(tubo(serie(0, 1, 16).map(t => { const f = t * 2 * Math.PI, w0 = 0.55 * (1 - Math.cos(f)), w = 0.2 * Math.sin(f) * (1 - Math.cos(f)) * 0.9; return su(da[0] - d.x * w0 + n[0] * w, da[1] - d.y * w0 + n[1] * w, Q + 0.1 * (1 - Math.cos(f)) / 2); }), 0.028, m));
    for (const q of [da, a]) { const o = pezzo(new SphereGeometry(0.034, 12, 8), m); o.position.copy(su(...q, Q)); g.push(o); }
    const [l, y] = giu.at(-1), sopra = [[a[0] - d.x * 0.12, a[1] - d.y * 0.12, Q], [...a, Q], ...giu.map(([x, z]) => [x, z, z > ESCE ? h : -0.12])];
    const dentro = [[l + v * 0.32, y - 0.12, -0.2], [l + v * 0.62, y + 0.3, -0.22], [l + v * 0.72, y + 0.95, -0.1]];
    const curva = new CatmullRomCurve3([...sopra, ...dentro].map(p => su(...p)), false, 'centripetal'), c = curva.getPoints(220), k = c.findIndex(p => Math.atan2(Math.hypot(p.x, p.y), p.z) < LIMBUS + ESCE / 12);
    // fino all'uscita il filo resta sopra la sclera, poi scende poco a poco nello spessore: così non fa scalini
    c.forEach((p, i) => { const r = p.length(); if (r < 12.03) p.setLength(r + (12.03 - r) * (1 - liscio((i - k) / 30))); });
    // a congiuntiva chiusa il filo è tutto grigio, in un pezzo solo; altrimenti è nero solo dove sta in superficie
    if (coperta) g.push(davantiA(tubo(c.slice(Math.round(220 / (sopra.length + dentro.length - 1))), 0.026, grigio(), 260)));
    else g.push(tubo(c.slice(0, k + 1), 0.026, m, 160), davantiA(tubo(c.slice(k), 0.026, grigio(), 120)));
    return g;
  }
  const SUTURE = [
    { da: [-2.85, 2.6], a: [-1.6, 1.1], verso: -1, giu: [[-1.25, 0.65], [-1.1, 0.1], [-1.3, -0.55], [-1.75, -1.1]] },
    { da: [2.85, 2.6], a: [1.6, 1.1], verso: 1, giu: [[1.25, 0.65], [1.1, 0.1], [1.3, -0.55], [1.75, -1.1]] },
    { da: [0, 2.6], a: [0, 1.15], verso: 0.7, giu: [[0.02, 0.65], [0.08, 0.1], [0.2, -0.6], [0.38, -1.15]] },
  ];
  const suture = coperta => insieme(SUTURE.map(s => sutura(s, coperta)));

  // ── Congiuntiva ──
  const congiuntiva = o => Object.assign(TESSUTI.congiuntiva(), o);
  // aperta al fornice: scoperta davanti allo sportello, con il margine ripiegato
  const LA = 4.6, YA = 5.0, apre = l => Math.abs(l) >= LA ? 0 : YA * (1 - Math.abs(l / LA) ** 2.6) ** 0.5;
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
  // quattro punti: due a borsa di tabacco agli angoli e due a materassaio orizzontale al centro. Dove il filo passa
  // sotto la congiuntiva (alta 0,14) si vede più chiaro.
  const filo = () => nylon({ color: 0x5b3a94 }), nodo = (l, y, m) => [pezzo(new SphereGeometry(0.075, 14, 10), m), ...[-1, 1].map(k => tubo([su(l, y, 0.06), su(l + k * 0.12, y - 0.14, 0.12), su(l + k * 0.2, y - 0.3, 0.05)], 0.024, m, 14))].map((o, i) => { if (!i) o.position.copy(su(l, y, 0.07)); return o; });
  const borsa = v => { const m = filo(), l = v * 4.0; return [tubo(serie(0, 1, 40).map(t => { const f = t * 2 * Math.PI - Math.PI / 2; return su(l + 0.6 * Math.cos(f), 0.62 + 0.6 * Math.sin(f), 0.15 + 0.07 * Math.cos(8 * f)); }), 0.034, m, 220), ...nodo(l, 0.0, m)]; };
  const materassaio = l => { const m = filo(), a = 0.62; return [tubo([[-a, -0.32, 0.03], [-a, -0.1, 0.04], [-a, 0.25, 0.07], [-a, 0.7, 0.1], [-a + 0.05, 0.92, 0.2], [-a / 2, 0.95, 0.2], [a / 2, 0.95, 0.2], [a - 0.05, 0.92, 0.2], [a, 0.7, 0.1], [a, 0.25, 0.07], [a, -0.1, 0.04], [a, -0.32, 0.03], [a / 2, -0.36, 0.04], [0, -0.36, 0.05], [-a / 2, -0.36, 0.04], [-a, -0.32, 0.03]].map(([x, y, h]) => su(l + x, y, h)), 0.034, m, 160), ...nodo(l, -0.36, m)]; };
  const punti = () => [borsa(-1), borsa(1), materassaio(-1.35), materassaio(1.35)];

  // ── Sezione: bozza ampia e posteriore, liquido sotto lo sportello ──
  const APRE = 5, bozza = gobba(1.35, 0.36, 0.42, 6.2, 0.6), arcoB = [LIMBUS + 0.02, LIMBUS + 0.95], mezzo = [90, 200];
  const sopra = (t, f) => { const l = larga(t, f), y = (t - LIMBUS) * 12, sp = y > 0.3 && y < 2.2 && Math.abs(l) < 2.8 ? 0.2 * liscio((y - 0.3) / 1) : 0; return Math.max(bozza(t, f), sp) + 0.14 * liscio((t - LIMBUS) / 0.05); };
  const sotto = t => sullembo(t, 0, LETTO, APRE, 0.05), solleva = t => sullembo(Math.min(t, Z), 0, 12, APRE, 0.05).length() - 12;
  const lama = cassa((a, b, c) => { const t = A + (Z - A) * a, d = (F - 0.4) * b; return c ? sullembo(t, d, LETTO - 0.004, APRE, 0.05) : squadraPunto(suGlobo(LETTO + 0.003, t, 90 + d)); }, 40, 16);
  const pozzo = [P(11.28, A1 + 0.001), P(LETTO + 0.01, A1 + 0.001), P(LETTO + 0.01, B - 0.001), P(11.28, B - 0.001)];
  const faccia = q => nelPiano(q, 90);

  const acqua = o => Object.assign(TESSUTI.acqua(), o);
  const chiuso = tessuti(false).o, scoperto = tessuti(false).o, alzato = tessuti(false).o, taglio = tessuti(true).o;
  const flussi = [0, 1, 2, 3].map(k => ({ n: 26, v: 0.1, r: 0.045, sopra: false,
    punti: [faccia([1.4, 10.9]).add(new Vector3(-0.7 * k, 0, 0)), faccia([3.6, 10.55]).add(new Vector3(-0.25 * k, 0, 0)), faccia([5.1, 10.0]), faccia(P(11.35, 0.566)), faccia(P(11.68, 0.57)), suGlobo((LETTO + sotto(0.62).length()) / 2, 0.62, 90 + 2 * k), suGlobo((LETTO + sotto(0.65).length()) / 2, 0.65, 90 + 4 * k), suGlobo((LETTO + sotto(Z).length()) / 2, Z, 90 + 5 * k),
      suGlobo(12.35, Z + 0.05, 91 + 8 * k), suGlobo(12.6, Z + 0.13, 93 + 12 * k), suGlobo(12.4, Z + 0.24, 95 + 15 * k)], largo: [0.8, 0.35, 0.16, 0.1, 0.06, 0.03, 0.03, 0.05, 0.3, 0.5, 0.45] }));

  const coperta = () => pezzo(velo((t, f) => bassa(t, f) + 0.06 + 0.08 * liscio((t - LIMBUS) / 0.05), [LIMBUS - 0.012, 1.75], [-90, 270], 80, 180), congiuntiva({ opacity: 0.5 }), 3);
  return {
    gruppi: {
      iride: insieme(chiuso.clone(), lembo(0, false), coperta()),
      apertura: insieme(alzato, letto(), lembo(125, false), aperta()),
      sportello: insieme(scoperto, lembo(0, false), incisione(), suture(), aperta()),
      chiusura: insieme(chiuso, lembo(0, false), incisione(), suture(true), coperta(), punti()),
      occhio: insieme(taglio, lembo(APRE, true, 0.05),
        pezzo(lama, acqua({ opacity: 0.6 }), 2), pezzo(rotazione(pozzo, 90, 90 + H - 0.2, 4), acqua({ opacity: 0.6 }), 2),
        pezzo(velo((t, f) => bozza(t, f) + 0.02, arcoB, mezzo, 90, 70), TESSUTI.acqua(), 2), pezzo(facciaVelo(bozza, [Z, arcoB[1]], 90, 100), acqua({ opacity: 0.55 }), 2),
        pezzo(facciaVelo(bozza, [LIMBUS + 0.03, Z], 90, 60, t => solleva(t) + 0.01), acqua({ opacity: 0.55 }), 2),
        pezzo(velo(sopra, arcoB, mezzo, 90, 70), TESSUTI.congiuntiva(), 3), pezzo(facciaVelo(sopra, arcoB, 90, 120, t => bozza(t, 90) + 0.01), congiuntiva({ opacity: 0.85 }), 3)),
    },
    viste: {
      apertura: { gruppo: 'apertura', largo: 13, basso: 10, giro: 16, alto: 52, punto: [0, 5.9, 10.0], etichette: [
        ['Sclerostomia', faccia(P(LETTO, B - 0.004)), [0.16, 0.1]], ['Letto dello sportello', su(-1.6, 1.5, -0.26), [-0.17, -0.02]], ['Sportello sollevato', sullembo(0.66, 11, LETTO, 125, 0.2), [-0.15, 0.09]], ['Congiuntiva ripiegata', su(2.9, 4.3, 0.2), [0.12, -0.08]]] },
      sportello: { gruppo: 'sportello', largo: 13.5, basso: 10.6, giro: 0, alto: 46, punto: [0, 5.7, 10.0], etichette: [
        ['Suture rilasciabili', su(-2.2, 1.7, 0.08), [-0.17, -0.09]], ['Sportello sclerale', su(0.75, 1.5, 0.02), [0.19, -0.12]], ['Limbus', su(2.9, 0, 0.05), [0.14, 0.05]], ['Cornea', su(-1.6, -3.4, 0), [-0.13, 0.05]]] },
      chiusura: { gruppo: 'chiusura', largo: 17, basso: 13, giro: 0, alto: 40, punto: [0, 4.9, 8.6], etichette: [
        ['Congiuntiva richiusa', su(-3.4, 5.2, 0.3), [-0.12, -0.1]], ['Suture in trasparenza', su(2.2, 1.7, 0.08), [0.17, -0.1]], ['Punto a borsa di tabacco', su(4.6, 0.62, 0.2), [0.11, 0.07]], ['Punto a materassaio', su(-1.35, 0.95, 0.2), [-0.24, -0.02]]] },
      iride: { gruppo: 'iride', largo: 13, basso: 9.6, giro: 0, alto: 2, punto: [0, 2.2, 10], etichette: [
        ['Iridectomia', nelPiano([5.0, 9.2], 90), [0.17, -0.02]], ['Iride', nelPiano([3.9, 9.45], 215), [-0.14, 0.04]], ['Pupilla', nelPiano([1.0, 9.3], -40), [0.17, 0.06]]] },
      occhio: { gruppo: 'occhio', largo: 16, basso: 12, giro: 60, alto: 18, punto: [0, 7.1, 8.8], flussi, etichette: [
        ['Bozza filtrante', suGlobo(13.35, LIMBUS + 0.36, 91), [0.13, -0.09]], ['Sportello sclerale', faccia(P(11.95, 0.64)), [-0.05, -0.2]], ['Sclerostomia', faccia(P(11.45, 0.562)), [-0.19, -0.13]],
        ['Camera anteriore', nelPiano([1.8, 11.0], 90), [-0.15, 0.03]], ['Iridectomia', nelPiano([4.9, 9.1], 90), [0.13, 0.13]], ['Sclera', suGlobo(11.65, LIMBUS + 0.85, 90), [0.09, 0.07]], ['Iride', nelPiano([3.2, 9.25], 90), [-0.02, 0.17]]] },
    },
  };
}
