// Esami del glaucoma: tonometria, pachimetria, gonioscopia, disco ottico, OCT e campo visivo. Scene in codice, come i laser.
// Scelte di Corrado (27/12/2026): lente gonioscopica Volk G-4, pachimetro ottico, e lo stesso caso in disco, OCT e campo:
// occhio destro, danno in basso e temporale (ore 7) → fibre ridotte nello stesso punto → difetto arcuato superiore. Misure in mm;
// nel fondo oculare x = nasale (+), y = alto, z = verso chi guarda, come lo vede l'esaminatore. Gli spessori sono accentuati.
import { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, MeshBasicMaterial, DoubleSide, TubeGeometry, CylinderGeometry, ConeGeometry, CircleGeometry, RingGeometry, SphereGeometry, TorusGeometry, PlaneGeometry, BoxGeometry, ExtrudeGeometry, Shape, Path, CanvasTexture, SRGBColorSpace, CatmullRomCurve3, Vector3, Euler, Matrix4, Float32BufferAttribute, InstancedMesh, Color } from 'three';
import { suGlobo, nelPiano, rotazione, cassa, geo, rad } from './forme.js';
import { TESSUTI } from './occhio.js';
import { P, liscio, serie, pezzo, insieme, interpola, luceM, vetro, pupillaNera, alone, sulTaglio, tratto, TH, trabecolato, irideFitta, irideChiusa } from './laser.js';

const opaco = (color, o = {}) => new MeshStandardMaterial({ color, roughness: 0.6, side: DoubleSide, ...o });
const mix = (a, b, k) => a + (b - a) * k;
const gauss = (a, c, w) => { const d = ((a - c) % 360 + 540) % 360 - 180; return Math.exp(-d * d / (2 * w * w)); };
const V = (...p) => new Vector3(...p);
const F = 90, taglio = q => nelPiano(q, F);
// altezza della faccia davanti della cornea a distanza u dall'asse
const cornea = prof => { const f = prof.cornea.slice(0, 14); return u => { u = Math.abs(u); for (let i = 1; i < f.length; i++) if (u <= f[i][0]) return mix(f[i - 1][1], f[i][1], (u - f[i - 1][0]) / (f[i][0] - f[i - 1][0])); return f.at(-1)[1]; }; };
// curva morbida per i punti dati (Hermite con pendenze medie)
const interpolaDolce = (t, x) => { const m = t.map((_, i) => { const a = t[Math.max(0, i - 1)], b = t[Math.min(t.length - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); }); let i = 1; while (i < t.length - 1 && x > t[i][0]) i++; const [a, p] = t[i - 1], [b, q] = t[i], h = b - a, k = Math.min(1, Math.max(0, (x - a) / h)); return p * (1 + 2 * k) * (1 - k) ** 2 + q * k * k * (3 - 2 * k) + h * m[i - 1] * k * (1 - k) ** 2 - h * m[i] * k * k * (1 - k); };
const infittisci = (p, passo) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / passo)); return Array.from({ length: k }, (_, j) => [mix(a[0], b[0], j / k), mix(a[1], b[1], j / k)]); });
const freccia = (a, b, r, m) => { const d = V().subVectors(b, a), L = d.length(), g = new Group(), p = Math.min(r * 3.2, L * 0.5); d.normalize();
  g.add(pezzo(new CylinderGeometry(r, r, L - p, 20).translate(0, (L - p) / 2, 0), m, 9), pezzo(new ConeGeometry(r * 2.3, p, 24).translate(0, L - p / 2, 0), m, 9));
  g.quaternion.setFromUnitVectors(V(0, 1, 0), d); g.position.copy(a); return g; };
// superficie aperta con la faccia buona verso l'asse k (0 x, 1 y, 2 z)
const versoAlto = (g, k = 2) => { const n = g.attributes.normal.array; let t = 0; for (let i = k; i < n.length; i += 3) t += n[i]; if (t < 0) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; g.computeVertexNormals(); } return g; };
// solido di rotazione trasparente visto in sezione
const lente = (p, giro, op = 0.18) => [pezzo(rotazione(p, ...giro, 72, 'guscio'), vetro({ opacity: op }), 5), ...(giro[1] - giro[0] < 359 ? giro.map(g => pezzo(rotazione(p, g, g, 1, 'facce'), vetro({ opacity: op + 0.05 }), 4)) : [])];
// sostituisce la cornea di un occhio
function conCornea(o, p, giro) {
  o.remove(...o.children.filter((c, i, t) => c.name === 'cornea' || (t[i - 1]?.name === 'cornea')).filter(c => c.name !== 'nervo'));
  o.add(pezzo(rotazione(p, ...giro, 72, 'guscio'), TESSUTI.cornea(), 5));
  if (giro[1] - giro[0] < 359) o.add(pezzo(rotazione(p, ...giro, 1, 'facce'), opaco(0x8fcbd2, { roughness: 0.35 })));
  return o;
}
const metallo = o => new MeshStandardMaterial({ color: 0xaeb8c2, metalness: 0.75, roughness: 0.32, side: DoubleSide, ...o });
const nero = () => opaco(0x242b35, { roughness: 0.55 });

// ═══ Tonometria di Goldmann ═══
const RA = 1.53;                                                             // appianamento di 3,06 mm di diametro
const appiana = (p, zf, u0) => infittisci(p, 0.12).map(([u, z], i, t) => [u, u < u0 ? z - Math.max(0, zf(u) - zf(u0)) : z]);
// Testina del tonometro AT 900 (dalle foto Haag-Streit): prisma di plastica satinata con la punta chiara e la faccia trasparente di 7 mm,
// i due prismi all'interno con la linea che li separa, scala in gradi, supporto nero e asta d'acciaio
const ZS = 14.2, LS = 11;                                                     // dal contatto al supporto; profondità del supporto
function conoGoldmann(z0, giro, punta = 0.5) {
  const intero = giro[1] - giro[0] > 359, z = q => z0 + q, satin = (color, opacity) => new MeshPhysicalMaterial({ color, opacity, roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.35, transparent: opacity < 1, depthWrite: opacity === 1, side: DoubleSide });
  const g = [
    pezzo(rotazione([[3.5, z(0)], [3.62, z(0.18)], [3.86, z(4)], [3.5, z(4)], [3.3, z(0.18)]], ...giro, 96, 'guscio'), satin(0xf4f8fb, punta), 4),       // punta chiara
    pezzo(rotazione([[3.86, z(4)], [3.93, z(4.12)], [5.05, z(ZS)], [4.6, z(ZS)], [3.5, z(4.12)]], ...giro, 96, 'guscio'), satin(0x8494a4, intero ? 1 : 0.62), 3),    // corpo grigio
    pezzo(rotazione([[0, z(0)], [3.5, z(0)], [3.5, z(0.03)], [0, z(0.03)]], ...giro, 96, 'guscio'), vetro({ opacity: 0.16 }), 5)];
  for (const [a, b, c] of [[0, 180, 0x55626f], [180, 360, 0x2c3641]]) {                                            // i due prismi
    const [i, f] = intero ? [a, b] : a ? [180, 270] : [90, 180];
    g.push(pezzo(rotazione([[0, z(4.6)], [3.0, z(4.6)], [3.0, z(4.7)], [0, z(4.7)]], i, f, 48), new MeshPhysicalMaterial({ color: c, roughness: 0.12, clearcoat: 1, transparent: true, opacity: intero ? 0.6 : 0.35, side: DoubleSide }), 2));
  }
  g.push(pezzo(new BoxGeometry(intero ? 6 : 3, 0.07, 0.05).translate(intero ? 0 : -1.5, 0, z(4.56)), new MeshBasicMaterial({ color: 0xe3edf5 }), 3));
  if (!intero) g.push([90, 270].map(k => pezzo(rotazione([[0, z(0)], [3.5, z(0)], [3.62, z(0.18)], [3.86, z(4)], [5.05, z(ZS)], [0, z(ZS)]], k, k, 1, 'facce'), vetro({ opacity: 0.26 }), 4)));
  // supporto: arrotondato in alto, smussato in basso, forato per guardarci attraverso
  const Q = 6.1, S = new Shape();
  if (intero) { S.moveTo(-Q, 0); S.absarc(0, 0, Q, Math.PI, 0, true); S.lineTo(Q, -5.2); S.lineTo(3.4, -8.6); S.lineTo(-3.4, -8.6); S.lineTo(-Q, -5.2); S.closePath(); const h = new Path(); h.absarc(0, 0, 4.3, 0, 2 * Math.PI, true); S.holes.push(h); }
  else { S.moveTo(0, 4.3); S.lineTo(0, Q); S.absarc(0, 0, Q, Math.PI / 2, Math.PI, false); S.lineTo(-Q, -5.2); S.lineTo(-3.4, -8.6); S.lineTo(0, -8.6); S.lineTo(0, -4.3); S.absarc(0, 0, 4.3, 1.5 * Math.PI, Math.PI / 2, true); }
  const nera = () => new MeshStandardMaterial({ color: 0x181c22, metalness: 0.35, roughness: 0.5, side: DoubleSide }), bianco = () => new MeshBasicMaterial({ color: 0xf1f4f6, side: DoubleSide });
  g.push(pezzo(new ExtrudeGeometry(S, { depth: LS - 0.5, bevelEnabled: intero, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 3, curveSegments: 48 }).translate(0, 0, z(ZS + 0.25)), nera()));
  if (intero) g.push(pezzo(new TorusGeometry(4.4, 0.18, 10, 72).translate(0, 0, z(ZS + LS)), nera()));
  g.push(pezzo(new CylinderGeometry(1.1, 1.1, 22, 28).translate(0, -19.5, z(ZS + 6)), metallo()));
  // scala solo sulla metà superiore, da 0 a 180°: tacche ogni 10°, più lunghe ogni 30°; lo 0 è a sinistra di chi guarda la punta
  const scritta = t => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const k = c.getContext('2d'); k.fillStyle = '#fff'; k.font = '700 52px Arial, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(t, 64, 34); const x = new CanvasTexture(c); x.colorSpace = SRGBColorSpace; return new MeshBasicMaterial({ map: x, transparent: true, side: DoubleSide, depthWrite: false }); };
  for (const v of intero ? [1, -1] : [-1]) {
    const posa = (o, e, R, q) => { const n = V(v * Math.cos(rad(e)), Math.sin(rad(e)), 0), su = V(-v * Math.sin(rad(e)), Math.cos(rad(e)), 0), d = V(0, 0, -v); o.applyMatrix4(new Matrix4().makeBasis(d, su, n).setPosition(n.clone().multiplyScalar(R).setZ(z(q)))); g.push(o); };
    for (let e = 0; e <= (v < 0 ? 90 : 80); e += 10) { const L = e % 30 ? 0.9 : 1.5; posa(pezzo(new BoxGeometry(L, 0.16, 0.04), bianco(), 5), e, 5.06 - 0.055 * L, ZS - 0.15 - L / 2); }
    for (const [e, t] of v < 0 ? [[2, '0'], [30, '30'], [60, '60']] : [[2, '180'], [30, '150'], [60, '120']]) posa(pezzo(new PlaneGeometry(2.6, 1.3), scritta(t), 6), e, 4.98, ZS - 2.7);
    posa(pezzo(new BoxGeometry(1.4, 0.18, 0.04), bianco(), 5), 0, Q + 0.27, ZS + 1.3); if (v < 0) posa(pezzo(new PlaneGeometry(3, 1.5), scritta('0'), 6), 0, Q + 0.29, ZS + 3);
    const vite = pezzo(new CylinderGeometry(0.75, 0.75, 0.6, 24).rotateZ(Math.PI / 2).translate(v * (Q + 0.35), -3.9, z(ZS + 8.4)), metallo()); g.push(vite);
  }
  return g;
}
export function tonometria(_, occhio, prof) {
  const zc = cornea(prof), zf = zc(RA), VERDE = 0xb6ff3c, BLU = 0x3f6bff;
  const piatta = appiana(prof.cornea, zc, RA);
  const menisco = (giro, op) => pezzo(rotazione([[RA, zf], [RA + 0.5, zf], [RA + 0.5, zc(RA + 0.5)], [RA + 0.25, zc(RA + 0.25)]], ...giro, 72), new MeshBasicMaterial({ color: VERDE, transparent: true, opacity: op, side: DoubleSide }), 6);
  const intero = [0, 360], mezzo = [90, 270];
  const lampada = V(-24, 5, 24), luce = [tratto(lampada, V(0, 0, zf + 0.2), 1.9, 2.6, luceM(BLU, 0.3)), alone(4.2, BLU, 0.75, new Matrix4().makeTranslation(0, 0, zf + 0.25))];
  const esame = insieme(pupillaNera(conCornea(occhio(null, true), piatta, intero)), conoGoldmann(zf, intero, 0.55), menisco(intero, 0.95), luce);
  const cono = insieme(conoGoldmann(zf, intero, 0.9));
  const dentro = new MeshBasicMaterial({ color: 0x63c8ff }), fuori = new MeshBasicMaterial({ color: 0xffc85a });
  const app = insieme(conCornea(occhio([-90, 90], true), piatta, mezzo), conoGoldmann(zf, mezzo), menisco(mezzo, 1),
    [-1, 0, 1].map(k => freccia(taglio([k * 1.0, 10.5]).setX(0.1), taglio([k * 1.0, 12.1]).setX(0.1), 0.055, dentro)), [-1, 0, 1].map(k => freccia(taglio([k * 1.0, 15.9]).setX(0.1), taglio([k * 1.0, 13.55]).setX(0.1), 0.055, fuori)));
  // ── Quello che vede il medico: il biprisma sposta le due metà del cerchio di 3,06 mm, e i bordi interni si toccano quando il cerchio ha quel diametro ──
  const K = 1.45, arco = su => { const o = pezzo(new RingGeometry(RA * K, RA * K + 0.42, 72, 1, su ? 0 : Math.PI, Math.PI), new MeshBasicMaterial({ color: VERDE, side: DoubleSide }), 3); o.position.set((su ? -1 : 1) * RA * K, su ? 0.02 : -0.02, 0.05); return o; };
  // il campo è la faccia del prisma: i semicerchi arrivano quasi al suo margine, la linea è il confine fra i due prismi
  const RP = 5.75, archi = [arco(true), arco(false)], campoBlu = pezzo(new CircleGeometry(RP, 96), new MeshBasicMaterial({ color: 0x17308f }), 1);
  const bordo = [pezzo(new RingGeometry(RP, RP + 0.75, 120), opaco(0x9fb2c6, { roughness: 0.4 }), 2), pezzo(new TorusGeometry(RP + 0.8, 0.16, 12, 120), nero(), 2)];
  const riga = pezzo(new PlaneGeometry(2 * RP, 0.035).translate(0, 0, 0.04), new MeshBasicMaterial({ color: 0x8fb0ff, transparent: true, opacity: 0.45 }), 2);
  const semi = insieme(campoBlu, alone(RP - 0.1, 0x4f74ff, 0.8, new Matrix4().makeTranslation(0, 0, 0.02)), riga, bordo, archi);
  const cime = [1, -1].map(v => V(-v * RA * K, v * (RA * K + 0.2), 0.1));                // le etichette seguono i semicerchi
  const animaArchi = t => { const c = t > 3.001 ? (t - 3) % 7 : 5, d = c < 3.5 ? mix(0.72, 1.14, liscio(c / 2.4)) - 0.14 * liscio((c - 2.4) / 1.1) : 1; archi.forEach((a, i) => { a.scale.set(d, d, 1); cime[i].y = (i ? -1 : 1) * (RA * K + 0.2) * d; }); };
  return {
    gruppi: { esame, cono, appiana: app, semicerchi: semi },
    viste: {
      esame: { gruppo: 'esame', largo: 52, basso: 34, giro: 62, alto: 13, punto: [0, -2, 15.5], etichette: [
        ['Cono', V(3.6, 2.4, zf + 7), [0.02, -0.2]], ['Luce blu', V(-21, 4.6, 22.4), [-0.02, -0.1]], ['Cornea', V(3.4, -3.6, 11.4), [0.1, 0.16]], ['Supporto', V(6.2, -3, zf + ZS + 5), [-0.12, 0.08]], ['Cerchio di fluoresceina', V(1.4, -1.2, zf), [-0.03, 0.27]]] },
      cono: { gruppo: 'cono', largo: 34, basso: 25, giro: 209, alto: 11, punto: [0, -2.4, zf + 12], etichette: [
        ['Faccia che tocca la cornea', V(-0.6, 2.9, zf), [-0.06, -0.2]], ['Linea fra i due prismi', V(0.9, 0, zf + 4.5), [-0.1, 0.27]], ['Scala in gradi', V(-5 * Math.cos(rad(40)), 5 * Math.sin(rad(40)), zf + ZS - 1), [0.02, -0.17]], ['Supporto', V(-6.2, -3.4, zf + ZS + 5), [0.17, 0.05]], ['Asta', V(-0.8, -12, zf + ZS + 6), [0.15, 0.03]]] },
      appiana: { gruppo: 'appiana', dentro: true, largo: 16, basso: 10.4, giro: 76, alto: 9, punto: [0, 0, 13.1], quote: [[[0.06, -RA, zf + 3.4], [0.06, RA, zf + 3.4], [0, 0, 0.2]]], guide: [-RA, RA].map(y => [[0.06, y, zf + 0.3], [0.06, y, zf + 3.4]]), etichette: [
        ['3,06 mm', V(0.06, RA, zf + 3.4), [-0.05, -0.1]], ['Forza del tonometro', V(0.1, -1.0, 15.2), [-0.12, 0.1]], ['Pressione dell\u2019occhio', V(0.1, -1.0, 10.8), [0.1, 0.13]], ['Fluoresceina al margine del contatto', taglio([RA + 0.3, zf - 0.05]), [0.06, -0.13]], ['Cornea', taglio([-3.6, 11.98]), [-0.1, 0.05]]] },
      semicerchi: { gruppo: 'semicerchi', largo: 19, basso: 14.2, giro: 0, alto: 0, punto: [0, 0, 0], anima: animaArchi, etichette: [
        ['Bordi interni', V(0, 0, 0.1), [0.27, 0.15]], ['Semicerchio superiore', cime[0], [-0.24, -0.05]], ['Semicerchio inferiore', cime[1], [-0.33, 0.06]]] },
    },
  };
}

// ═══ Pachimetria ottica ═══
export function pachimetria(_, occhio, prof) {
  const zc = cornea(prof), LUCE = 0x9fd4ff, mezzo = [90, 270];
  const testa = z => insieme(pezzo(rotazione([[0, z], [3.2, z], [3.2, z + 0.4], [6.6, z + 2.6], [6.6, z + 9], [0, z + 9]], 0, 360, 72), nero()), pezzo(new TorusGeometry(3.3, 0.16, 12, 80).translate(0, 0, z + 0.1), metallo()), pezzo(new CircleGeometry(3.1, 64).translate(0, 0, z - 0.02), new MeshBasicMaterial({ color: 0x35506e, side: DoubleSide })), alone(2.6, LUCE, 1, new Matrix4().makeTranslation(0, 0, z - 0.05)));
  // lama di luce nel piano x = 0
  const lama = (z0, z1, h0, h1, op, x = 0.03) => pezzo(geo([x, -h0, z0, x, h0, z0, x, -h1, z1, x, h1, z1], null, [0, 1, 2, 1, 3, 2]), luceM(LUCE, op), 7);
  const esame = insieme(occhio([-90, 90], true), lama(zc(0), 26, 2.6, 2.6, 0.26), testa(26));
  const eco = [zc(0), 12.598].map((z, i) => [alone(0.42, 0xffffff, 1, sulTaglio([0, z], F, 0.05)), alone(0.16, 0xffffff, 1, sulTaglio([0, z], F, 0.06))]);
  const spessore = insieme(occhio([-90, 90], true), lama(12.3, 17, 0.09, 0.09, 0.8, 0.045), lama(12.3, 17, 0.32, 0.32, 0.22, 0.04), eco);
  // ── Tre calotte con spessori diversi (differenza accentuata tre volte) ──
  const R0 = 7.8, calotta = (s, x, zf0 = 0) => { const su = serie(0, 3.1, 40).map(u => [u, Math.sqrt(R0 * R0 - u * u) - R0]), giu = serie(3.1, 0, 40).map(u => [u, Math.sqrt(R0 * R0 - u * u) - R0 - s * (1 + 0.012 * u * u)]);
    const p = [...su, ...giu].map(([u, z]) => [u, z - Math.max(0, zf0 - (R0 - Math.sqrt(R0 * R0 - Math.min(u, 9) ** 2)))]);
    const g = insieme(pezzo(rotazione(p, 0, 180, 72, 'guscio'), new MeshPhysicalMaterial({ color: 0x9fdbe6, roughness: 0.12, clearcoat: 0.6, transparent: true, opacity: 0.55, side: DoubleSide })), pezzo(rotazione(p, 0, 180, 1, 'facce'), new MeshBasicMaterial({ color: 0x7cc3d0, side: DoubleSide })));
    g.applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2)); const f = new Group(); f.rotation.y = 0; f.add(g); f.position.x = x; return f; };
  const S = [0.36, 0.54, 0.72], X = [-7.2, 0, 7.2], tre = insieme(S.map((s, i) => calotta(s, X[i])));
  // ── Stessa pressione, forza diversa ──
  const ZF = R0 - Math.sqrt(R0 * R0 - RA * RA), oro = new MeshBasicMaterial({ color: 0xffc85a }), blu = new MeshBasicMaterial({ color: 0x63c8ff });
  const prova = (s, x, f) => { const c = lente([[0, 0], [3.0, 0], [3.4, 4.4], [0, 4.4]], [0, 180], 0.3), g = insieme(c); g.applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2)); g.position.set(x, -ZF, 0);
    return [calotta(s, x, ZF), g, [-1, 0, 1].map(k => freccia(V(x + k * 1.05, -2.6 - s, 0.1), V(x + k * 1.05, -0.45 - s, 0.1), 0.075, blu)), freccia(V(x, 0.15 + f, 0.1), V(x, 0.02 - ZF + 0.1, 0.1), 0.2, oro)]; };
  const effetto = insieme(prova(S[0], -4.6, 1.7), prova(S[2], 4.6, 4.0));
  const q = (i) => [[X[i], 0, 0.06], [X[i], -S[i], 0.06], [0.22, 0, 0]];
  return {
    gruppi: { esame, spessore, tre, effetto },
    viste: {
      esame: { gruppo: 'esame', dentro: true, largo: 48, basso: 28, giro: 66, alto: 14, punto: [0, 0, 13], etichette: [
        ['Strumento ottico', V(4, 5.0, 30), [0.02, -0.1]], ['Fascio di luce', V(0, -2.2, 19.5), [0.02, 0.13]], ['Cornea', taglio([3.4, 12.35]), [0.09, -0.11]]] },
      spessore: { gruppo: 'spessore', dentro: true, largo: 5.4, basso: 3.3, giro: 74, alto: 8, punto: [0, 0, 12.85], quote: [[[0.07, -0.55, zc(0.55)], [0.07, -0.55, 12.567], [0, 0.12, 0]]], etichette: [
        ['Spessore della cornea', V(0.07, -0.55, 12.85), [-0.12, 0.13]], ['Superficie esterna', V(0.05, 0, zc(0)), [-0.12, -0.16]], ['Superficie interna', V(0.05, 0, 12.598), [0.17, -0.12]], ['Fascio di luce', V(0.05, 0.05, 14.5), [-0.06, -0.09]]] },
      tre: { gruppo: 'tre', largo: 21.6, basso: 9, giro: 0, alto: 10, punto: [0, -0.6, 0], quote: [0, 1, 2].map(q), etichette: ['Sottile', 'Nella media', 'Spessa'].map((t, i) => [t, V(X[i], -2.6, 0.06)]) },
      effetto: { gruppo: 'effetto', largo: 21, basso: 10.5, giro: 0, alto: 8, punto: [0, 0.4, 0], etichette: [
        ['Basta meno forza', V(-4.6, 1.3, 0.2), [-0.14, -0.13]], ['Serve più forza', V(4.6, 3.2, 0.2), [0.15, -0.08]], ['Cornea sottile', V(-6.6, -0.6, 0.1), [-0.06, 0.12]], ['Cornea spessa', V(6.6, -0.8, 0.1), [0.06, 0.12]], ['Stessa pressione', V(-3.55, -2.6, 0.1), [0.2, 0.05]]] },
    },
  };
}

// ═══ Gonioscopia con lente a quattro specchi ═══
export function gonioscopia(_, occhio, prof) {
  const zc = cornea(prof), LUCE = 0xffe27a, bersaglio = [5.9, 9.47], SP = [-6.0, 15.97], mezzo = [90, 270];
  const linea = (a, b, r = 0.1) => [tratto(taglio(a), taglio(b), r, r, luceM(LUCE, 0.4)), tratto(taglio(a), taglio(b), r * 0.4, r * 0.4, luceM(0xfffbe0, 0.95), 8)];
  // ── Senza lente: riflessione totale sulla superficie della cornea ──
  const rimbalzo = u1 => { const A = bersaglio, B = [u1, zc(u1) - 0.02], d = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(...d), e = 0.02, t = [2 * e, zc(u1 + e) - zc(Math.abs(u1 - e))], m = Math.hypot(...t), n = [-t[1] / m, t[0] / m], v = d.map(x => x / l), k = v[0] * n[0] + v[1] * n[1], r = [v[0] - 2 * k * n[0], v[1] - 2 * k * n[1]];
    let s = 0.3; while (s < 9 && zc(B[0] + r[0] * s) > B[1] + r[1] * s && Math.abs(B[0] + r[0] * s) < 5.45) s += 0.05;
    return [linea(A, B, 0.07), linea(B, [B[0] + r[0] * s, B[1] + r[1] * s], 0.07), alone(0.35, LUCE, 0.9, sulTaglio(B, F, 0.05))]; };
  const perche = insieme(occhio([-90, 90], true), trabecolato(90, 270), [0.5, 1.4, 2.3].map(rimbalzo), alone(0.6, LUCE, 0.95, sulTaglio(bersaglio, F, 0.05)));
  // ── La lente: Volk G-4 senza flangia. Corpo di vetro tondo (contatto 8,4 mm) tagliato da quattro facce piane a specchio, laccate di azzurro
  // fuori, e anello nero zigrinato. Lo specchio è inclinato in modo che la luce dell'angolo esca parallela all'asse ──
  const ZT = 19.5, meta = z => 6.0 + (z - 15.97) * 0.593, tondo = z => interpola([[11.9, 4.2], [12.3, 4.35], [15.2, 7.75], [17, 8.15], [ZT, 8.2]], z), semi = z => Math.sqrt(Math.max(0, tondo(z) ** 2 - meta(z) ** 2));
  const griglia = (f, n, m) => { const pos = [], idx = []; for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { pos.push(...f(i / n, k / m)); if (i && k) { const j = i * (m + 1) + k; idx.push(j, j - 1, j - m - 1, j - 1, j - m - 2, j - m - 1); } } return geo(pos, null, idx); };
  const corpoLente = intera => {
    const Z0 = 12.02, alt = q => mix(Z0, ZT, q), lati = [[-1, 0], [0, -1], [0, 1], ...(intera ? [[1, 0]] : [])], g = [], giroL = intera ? [0, 360] : mezzo;
    const argento = () => new MeshStandardMaterial({ color: 0xe6eef3, metalness: 0.92, roughness: 0.12, side: DoubleSide }), lacca = () => new MeshPhysicalMaterial({ color: 0x5fa3cf, roughness: 0.38, clearcoat: 0.5, side: DoubleSide });
    for (const [nx, ny] of lati) {
      const da = intera || nx ? -1 : ny > 0 ? 0 : -1, a = intera || nx ? 1 : ny > 0 ? 1 : 0;                    // metà faccia sul taglio (si tiene x < 0)
      const f = d => (q, k) => { const z = alt(q), h = meta(z) + d, w = Math.min(semi(z), meta(z)) * mix(da, a, k); return [nx * h - ny * w, ny * h + nx * w, z]; };
      g.push(pezzo(griglia(f(-0.04), 60, 24), argento(), 2), pezzo(griglia(f(0.03), 60, 24), lacca(), 2));
    }
    // fra una faccia e l'altra resta il corpo tondo
    for (const c of intera ? [45, 135, 225, 315] : [135, 225]) g.push(pezzo(griglia((q, k) => { const z = alt(q), l = 45 - Math.atan2(Math.min(semi(z), meta(z)), meta(z)) * 180 / Math.PI, a = rad(c + l * (2 * k - 1)), R = Math.min(tondo(z), meta(z) * Math.SQRT2); return [R * Math.cos(a), R * Math.sin(a), z]; }, 60, 16), lacca(), 2));
    const vetroTaglio = [...serie(0, 4.2, 20).map(u => [u, Math.max(zc(u) + 0.07, 11.9)]), ...serie(12.02, ZT, 24).map(z => [Math.min(tondo(z), meta(z)) - 0.05, z]), [0, ZT]];
    if (!intera) g.push(pezzo(rotazione(vetroTaglio, 90, 90, 1, 'facce'), vetro({ opacity: 0.2 }), 4), pezzo(rotazione(vetroTaglio, 270, 270, 1, 'facce'), vetro({ opacity: 0.2 }), 4));
    g.push(pezzo(rotazione([[0, zc(0) + 0.07], ...serie(0.3, 4.2, 14).map(u => [u, Math.max(zc(u) + 0.07, 11.9)]), [3.7, 12.05], [0, zc(0) + 0.09]], ...giroL, 72, 'guscio'), vetro({ opacity: 0.22 }), 5), pezzo(rotazione([[0, ZT], [8.2, ZT], [8.2, ZT + 0.02], [0, ZT + 0.02]], ...giroL, 72, 'guscio'), vetro({ opacity: 0.13 }), 5));
    // anello: due fasce zigrinate con la gola liscia in mezzo
    const nera = () => new MeshStandardMaterial({ color: 0x1b2029, metalness: 0.45, roughness: 0.42, side: DoubleSide }), anello = [[8.2, 18.7], [9.0, 18.7], [9.7, 19.3], [9.7, 20.9], [9.25, 21.05], [9.25, 22.35], [9.7, 22.5], [9.7, 23.6], [9.4, 23.9], [8.5, 23.9], [8.2, 23.4]];
    g.push(pezzo(rotazione(anello, ...giroL, 120), nera()));
    for (const [z0, z1] of [[19.35, 20.85], [22.55, 23.55]]) { const nk = intera ? 720 : 360; g.push(pezzo(griglia((q, k) => { const a = rad(mix(...giroL, k)), z = mix(z0, z1, q), R = 9.72 + 0.09 * Math.abs(Math.sin(a * 45 + z * 5)) * Math.abs(Math.sin(a * 45 - z * 5)); return [R * Math.cos(a), R * Math.sin(a), z]; }, 14, nk), nera())); }
    return g;
  };
  const interaV = insieme(pupillaNera(occhio(null, true)), corpoLente(true));
  const lenteV = insieme(occhio([-90, 90], true), trabecolato(90, 270), corpoLente(), linea(bersaglio, SP, 0.16), linea(SP, [SP[0], 27], 0.16), alone(0.7, LUCE, 0.95, sulTaglio(bersaglio, F, 0.05)), alone(0.6, LUCE, 0.8, sulTaglio(SP, F, 0.25)));
  // ── L'angolo da vicino: linea di Schwalbe, trabecolato, sperone sclerale, banda ciliare ──
  // angolo chiuso: l'iride si incurva in avanti e la sua periferia aderisce alla parete, dalla linea di Schwalbe allo sperone
  const AVANTI = [[2.1, 9.33], [2.9, 9.72], [3.7, 10.08], [4.4, 10.24], [4.9, 10.2], [5.25, 10.05], [5.5, 9.87]], PARETE = [[5.5, 9.87], [5.6, 9.755], [5.69, 9.65], [5.72, 9.618], [6.06, 9.405], [6.085, 9.35], [6.17, 9.44]];
  const lineare = (t, x) => { for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return mix(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t.at(-1)[1]; }, fronte = u => u < 5.5 ? interpolaDolce(AVANTI, u) : lineare(PARETE, u);
  const fitto = irideFitta(prof), piega = irideChiusa(fitto), radice = fitto.findIndex(([u]) => u > 6.12), chiusa = fitto.map(([u, z], i) => i < radice ? [u, u < 2.11 ? z : fronte(u)] : piega[i]), rett = (R1, R2, a, b) => [P(R1, a), P(R2, a), P(R2, b), P(R1, b)];
  const fetta = (p, g, m) => { const o = pezzo(rotazione(p, g, g, 1, 'facce'), m); o.position.x = 0.004; return o; };
  const strutture = () => [
    pezzo(rotazione(rett(11.17, 11.302, 0.5285, 0.5355), ...mezzo, 140), opaco(0xfbf6ea)), pezzo(rotazione(rett(11.2, 11.302, 0.5365, 0.573), ...mezzo, 140), opaco(0xc98f3e, { roughness: 0.8 })),
    pezzo(rotazione(rett(11.16, 11.302, 0.574, 0.581), ...mezzo, 140), opaco(0xfffaf0)), pezzo(rotazione([[5.90, 9.10], [6.045, 9.185], [6.115, 9.33], [6.10, 9.35], [6.02, 9.20], [5.885, 9.115]], ...mezzo, 140), opaco(0x4f3a34))];
  const scena = (iride, bande) => { const o = occhio([-90, 90], true), m = TESSUTI.uvea(); o.remove(o.getObjectByName('uvea')); o.add(pezzo(rotazione(iride, ...mezzo, 140, 'guscio'), m), fetta(iride, 90, m), fetta(iride, 270, m)); return insieme(o, bande); };
  const aperto = scena(fitto, strutture());
  // ── Gonioscopia dinamica: la lente preme al centro, il liquido spinge indietro l'iride e l'angolo si apre ──
  const AF = 0.75, incava = p => p.map(([u, z]) => [u, z - AF * (1 - liscio(u / 4.7))]), riaperta = irideChiusa(fitto, 0.12), parti = [], partiC = [];
  const morfo = (a, b, giro, seg, quali, m, ordine, elenco = parti) => { const [A, B] = [a, b].map(p => rotazione(p, ...giro, seg, quali)), o = pezzo(A.clone(), m, ordine); elenco.push(k => { for (const n of ['position', 'normal']) { const x = A.attributes[n].array, y = B.attributes[n].array, d = o.geometry.attributes[n]; for (let i = 0; i < x.length; i++) d.array[i] = x[i] + (y[i] - x[i]) * k; d.needsUpdate = true; } }); return o; };
  const freccia2 = new MeshBasicMaterial({ color: 0x63c8ff, transparent: true }), iriC = morfo(fitto, chiusa, mezzo, 140, 'guscio', TESSUTI.uvea(), 0, partiC);
  // la faccia del taglio si ridisegna a ogni passo: il profilo cambia forma e i triangoli di partenza uscirebbero dai bordi
  const facciaC = g => { const o = pezzo(rotazione(chiusa, g, g, 1, 'facce'), TESSUTI.uvea()); o.position.x = 0.004; partiC.push(k => { o.geometry.dispose(); o.geometry = rotazione(fitto.map(([u, z], i) => [mix(u, chiusa[i][0], k), mix(z, chiusa[i][1], k)]), g, g, 1, 'facce'); }); return o; };
  const oC = occhio([-90, 90], true); oC.remove(oC.getObjectByName('uvea'));
  const contatto = pezzo(rotazione([P(11.165, 0.531), P(11.2, 0.531), P(11.2, 0.574), P(11.165, 0.574)], 90, 90, 1, 'facce'), new MeshBasicMaterial({ color: 0xff5a3c, side: DoubleSide, transparent: true }), 3); contatto.position.x = 0.012;
  const spinge = insieme([4.75, 5.3].map((u, i) => freccia(taglio([u, 8.62 + 0.03 * i]).setX(0.03), taglio([u + 0.04, 9.12 + 0.03 * i]).setX(0.03), 0.028, freccia2)));
  const chiuso = insieme(oC, iriC, facciaC(90), facciaC(270), strutture(), contatto, spinge);
  let primaC = -1;
  const animaC = t => { const c = (t - 3) % 8, k = t > 3.001 ? 1 - liscio(c / 1) * (1 - liscio((c - 2) / 2)) : 1; if (Math.abs(k - primaC) < 1e-4) return; primaC = k; partiC.forEach(f => f(k)); contatto.material.opacity = liscio((k - 0.93) / 0.07); };
  const cor = infittisci(prof.cornea, 0.2), dinO = occhio([-90, 90], true); conCornea(dinO, cor, mezzo); dinO.remove(...dinO.children.slice(-2), dinO.getObjectByName('uvea'));
  dinO.add(morfo(cor, incava(cor), mezzo, 60, 'guscio', TESSUTI.cornea(), 5), morfo(cor, incava(cor), mezzo, 1, 'facce', opaco(0x8fcbd2, { roughness: 0.35 })), morfo(fitto.map((_, i) => chiusa[i]), riaperta, mezzo, 72, 'tutto', TESSUTI.uvea()));
  const lenteD = insieme(corpoLente()), spinta = insieme([-1.6, 1.6].map(y => freccia(V(0.2, y * 5.6, 27.4), V(0.2, y * 5.6, 24.2), 0.17, new MeshBasicMaterial({ color: 0xffc85a }))));
  const flussoD = new MeshBasicMaterial({ color: 0x63c8ff, transparent: true }), onda = insieme([1, -1].map(s => freccia(V(0.15, s * 2.6, 10.75), V(0.15, s * 4.75, 9.95), 0.075, flussoD)));
  const dinamica = insieme(dinO, trabecolato(90, 270), lenteD, spinta, onda);
  let prima = -1;
  const animaD = t => { const c = (t - 3) % 7, k = t > 3.001 ? liscio((c - 0.8) / 1.6) * (1 - liscio((c - 5) / 1.4)) : 1; if (Math.abs(k - prima) < 1e-4) return; prima = k; parti.forEach(f => f(k)); lenteD.position.z = spinta.position.z = -AF * k; flussoD.opacity = k; };
  const vicino = { dentro: true, largo: 3.3, basso: 2.1, giro: 80, alto: -16, punto: [0, 5.72, 9.62] };
  return {
    gruppi: { perche, intera: interaV, lente: lenteV, aperto, chiuso, dinamica },
    viste: {
      perche: { gruppo: 'perche', dentro: true, largo: 22, basso: 14.2, giro: 76, alto: 8, punto: [0, 0, 9.6], etichette: [
        ['Angolo', taglio(bersaglio), [-0.1, -0.06]], ['La luce torna indietro', taglio([1.4, zc(1.4)]), [-0.16, -0.1]], ['Cornea', taglio([-3.8, 11.9]), [-0.12, 0.05]], ['Iride', taglio([-3.4, 9.3]), [0.2, 0.05]]] },
      intera: { gruppo: 'intera', largo: 40, basso: 29, giro: 34, alto: 16, punto: [0, 0.3, 13], etichette: [
        ['Anello per impugnarla', V(9.3, -1.5, 21.7), [0.27, 0.12]], ['Specchi', V(-6.4, 0.6, 16.8), [-0.27, 0.05]]] },
      lente: { gruppo: 'lente', dentro: true, largo: 31, basso: 21.5, giro: 68, alto: 12, punto: [0, 0, 15.5], etichette: [
        ['Verso il medico', taglio([SP[0], 25.6]), [0.0, 0.12]], ['Specchio', taglio([-7.0, 17.7]), [0.14, 0.09]], ['Lente a quattro specchi', taglio([6.4, 17.2]), [-0.02, -0.14]], ['Angolo', taglio(bersaglio), [0.13, -0.06]]] },
      aperto: { ...vicino, gruppo: 'aperto', etichette: [
        ['Linea di Schwalbe', taglio(P(11.2, 0.532)), [-0.27, 0.04]], ['Trabecolato', taglio(P(11.24, 0.555)), [-0.27, -0.09]], ['Sperone sclerale', taglio(P(11.22, 0.5775)), [0.13, -0.1]], ['Banda ciliare', taglio([6.0, 9.22]), [0.2, -0.04]], ['Iride', taglio([5.2, 9.05]), [0.15, 0.04]], ['Cornea', taglio(P(11.6, 0.47)), [-0.12, 0.05]]] },
      chiuso: { ...vicino, gruppo: 'chiuso', anima: animaC, etichette: [
        ['Contatto iridotrabecolare', taglio(P(11.18, 0.552)), [-0.27, -0.12]], ['L\u2019iride si sposta in avanti', taglio([5.05, 9.6]), [0.3, 0.005]], ['Cornea', taglio(P(11.6, 0.47)), [-0.12, 0.05]]] },
      dinamica: { gruppo: 'dinamica', dentro: true, largo: 31, basso: 24, giro: 74, alto: 9, punto: [0, 0, 16.4], anima: animaD, etichette: [
        ['Leggera pressione', V(0.2, 8.96, 26), [-0.1, 0.1]], ['La cornea si incurva', taglio([0, zc(0) - AF - 0.3]), [-0.15, 0.17]], ['L\u2019angolo si apre', taglio([5.75, 9.4]), [0.12, -0.12]], ['Iride', taglio([-3.6, 9.3]), [0.12, 0.13]]] },
    },
  };
}

// ═══ Fondo oculare: testa del nervo ottico, usata da disco e OCT ═══
const DA = 0.88, DB = 0.97, DANNO = 250;                                      // semiassi del disco; sede del danno (ore 7)
const fondi = {
  sano: { c: [0.30, 0.37, 0.42, 0.52], d: 0.36, ripido: 0, tacca: 0, perdita: () => 0 },
  iniziale: { c: [0.52, 0.45, 0.46, 0.58], d: 0.52, ripido: 0.5, tacca: 0.36, perdita: a => 0.72 * gauss(a, DANNO, 13) },
  intermedio: { c: [0.76, 0.58, 0.54, 0.70], d: 0.62, ripido: 0.8, tacca: 0.2, perdita: a => 0.1 + 0.62 * gauss(a, DANNO, 25) },      // lo stadio dei referti
  avanzato: { c: [0.90, 0.80, 0.70, 0.88], d: 0.74, ripido: 1, tacca: 0.09, perdita: a => Math.min(0.92, 0.42 + 0.5 * gauss(a, DANNO, 34) + 0.18 * gauss(a, 105, 26)) },
};
const giro = (x, y) => (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
const fibre = a => 0.075 + 0.17 * gauss(a, 108, 27) + 0.185 * gauss(a, 252, 27) + 0.05 * gauss(a, 60, 24) + 0.05 * gauss(a, 300, 24);   // due gobbe: in alto e in basso
function fondo(nome) {
  const s = fondi[nome];
  const orlo = a => { const c = Math.cos(rad(a)), e = Math.sin(rad(a)), [I, S, N, T] = s.c; return Math.min(0.975, (e < 0 ? I : S) * e * e + (c > 0 ? N : T) * c * c + s.tacca * gauss(a, DANNO, 13)); };
  const spess = (a, r) => fibre(a) * (1 - s.perdita(a)) * Math.exp(-Math.max(0, r - 1) / 2.4);
  const quota = (x, y) => {
    const r = Math.hypot(x / DA, y / DB), a = giro(x / DA, y / DB), t = spess(a, r);
    if (r >= 1) return t;
    const o = orlo(a), largo = mix(0.75, 0.16, s.ripido) * o, k = liscio((r - (o - largo * 0.7)) / Math.max(0.03, Math.min(largo, 1 - o + largo * 0.7)));
    return mix(-s.d, t, k);
  };
  const L = { retina: new Color(0xc4532f), vena: new Color(0xf0a468), bordo: new Color(0xf0b98a), tessuto: new Color(0xf08a50), conca: new Color(0xfff0cf), poro: new Color(0xb9a88e), scuro: new Color(0x9c3a24) };
  const colore = (x, y) => {
    const r = Math.hypot(x / DA, y / DB), a = giro(x / DA, y / DB), c = new Color();
    if (r >= 1) {
      const R = Math.hypot(x, y), curvo = a + (x < 0 ? Math.sign(y) * (R - 1) * 13 : 0), sett = Math.sin(curvo * 0.93) * 0.45 + Math.sin(curvo * 2.13 + 1) * 0.35 + Math.sin(curvo * 0.31) * 0.2, forza = Math.min(1, spess(a, r) / 0.24);
      c.copy(L.scuro).lerp(L.retina, 0.45 + 0.55 * Math.min(1, forza * 1.6)).lerp(L.vena, forza * (0.42 + 0.3 * sett)).lerp(L.scuro, Math.min(0.75, s.perdita(a)));
      return c.lerp(L.bordo, Math.max(0, 1 - (r - 1) / 0.07) * 0.75);
    }
    const o = orlo(a), k = liscio((r - o + 0.12) / 0.2);
    c.copy(L.conca).lerp(L.tessuto, k);
    if (s.ripido && k < 0.3) { const g = Math.sin(x * 34) * Math.sin(y * 31 + Math.sin(x * 9)); if (g > 0.5) c.lerp(L.poro, 0.65 * s.ripido); }
    return c;
  };
  return { s, orlo, spess, quota, colore };
}
// Superficie del fondo su un cerchio di raggio R, fra due meridiani
function superficie(f, R, a0, a1, nr = 130, na = 300) {
  const pos = [], col = [], idx = [];
  for (let i = 0; i <= nr; i++) for (let k = 0; k <= na; k++) { const r = R * (i / nr) ** 0.85, a = rad(mix(a0, a1, k / na)), x = r * Math.cos(a), y = r * Math.sin(a), c = f.colore(x, y); pos.push(x, y, f.quota(x, y)); col.push(c.r, c.g, c.b); if (i && k) { const j = i * (na + 1) + k; idx.push(j, j - 1, j - na - 1, j - 1, j - na - 2, j - na - 1); } }
  const g = geo(pos, null, idx); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  versoAlto(g);
  return pezzo(g, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5, side: DoubleSide }));
}
const STRATI = [[0, -0.24, 0xd9794f], [-0.24, -0.38, 0x8e4630], [-0.38, -0.92, 0xead6c0]];   // resto della retina, coroide, sclera
const parete = (R, a0, a1, z0, z1, colore) => pezzo(rotazione([[R - 0.02, z0], [R, z0], [R, z1], [R - 0.02, z1]], a0, a1, 160, 'guscio'), opaco(colore));
const bordoFibre = (f, R, a0, a1, colore = 0xf2c46a) => { const pos = [], idx = []; for (let k = 0; k <= 200; k++) { const a = rad(mix(a0, a1, k / 200)), x = R * Math.cos(a), y = R * Math.sin(a); pos.push(x, y, 0, x, y, f.quota(x, y)); if (k) { const j = k * 2; idx.push(j - 2, j - 1, j, j, j - 1, j + 1); } } return pezzo(geo(pos, null, idx), opaco(colore)); };
// Vasi: percorsi sul disco e sulla retina, seguono la superficie (e quindi scendono nella conca)
const VASI = [
  [[0.16, 0.02], [0.2, 0.35], [0.1, 0.8], [-0.12, 1.2], [-0.75, 1.75], [-1.7, 2.15], [-3.4, 2.3]], [[0.18, -0.02], [0.2, -0.35], [0.06, -0.8], [-0.2, -1.2], [-0.8, -1.8], [-1.7, -2.25], [-3.4, -2.4]],
  [[0.2, 0.05], [0.42, 0.42], [0.72, 0.85], [1.3, 1.5], [2.1, 2.0], [3.3, 2.5]], [[0.2, -0.05], [0.42, -0.42], [0.75, -0.85], [1.35, -1.4], [2.1, -2.0], [3.3, -2.4]],
  [[-0.3, 1.36], [-0.25, 1.9], [0.05, 2.5], [0.2, 3.4]], [[-0.4, -1.42], [-0.25, -2.0], [0.1, -2.6], [0.2, -3.4]], [[-0.02, 0.12], [-0.45, 0.3], [-0.95, 0.42], [-1.7, 0.6]], [[-0.02, -0.12], [-0.5, -0.36], [-1.0, -0.46], [-1.75, -0.62]],
];
function vasi(f, R, tieni = () => true) {
  const g = [];
  VASI.forEach((p, i) => [[0.052, 0x7d1420, 0.065], [0.037, 0xc62a26, -0.065]].forEach(([r0, colore, sc]) => {
    if (i > 5 && sc > 0) return;
    const r1 = i > 5 ? 0.022 : i > 3 ? r0 * 0.6 : r0, c = new CatmullRomCurve3(p.map(([x, y], j) => { const [u, v] = p[Math.min(p.length - 1, j + 1)], [w, z] = p[Math.max(0, j - 1)], m = Math.hypot(u - w, v - z), o = sc * (1 + 0.35 * Math.sin(j * 1.7 + i)); return V(x - (v - z) / m * o, y + (u - w) / m * o, 0); }), false, 'centripetal');
    const pt = c.getPoints(150).filter(q => Math.hypot(q.x, q.y) < R - 0.03 && tieni(q)).map(q => V(q.x, q.y, f.quota(q.x, q.y) + r1 * 0.35));
    if (pt.length > 8) g.push(pezzo(new TubeGeometry(new CatmullRomCurve3(pt), 160, r1, 10), new MeshPhysicalMaterial({ color: colore, roughness: 0.35, clearcoat: 0.4 })));
  }));
  return g;
}
// Emorragia a fiamma sul bordo, dentro il fascio danneggiato
function emorragia(f, a0) {
  const pos = [], idx = [], nx = 26, ny = 12, d = V(Math.cos(rad(a0)), Math.sin(rad(a0)), 0), l = V(-d.y, d.x, 0);
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= ny; k++) { const t = i / nx, v = k / ny * 2 - 1, w = 0.115 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.06)) ** 0.7 * (1 + 0.25 * Math.sin(v * 9)), s = 0.88 + 0.62 * t + 0.07 * Math.sin(v * 8) * t, q = d.clone().multiplyScalar(s).addScaledVector(l, (w || 0) * v); pos.push(q.x, q.y, f.quota(q.x, q.y) + 0.014); if (i && k) { const j = i * (ny + 1) + k; idx.push(j, j - 1, j - ny - 1, j - 1, j - ny - 2, j - ny - 1); } }
  return pezzo(versoAlto(geo(pos, null, idx)), opaco(0xa30f16, { roughness: 0.4 }), 2);
}
const nervoDietro = (a0, a1, z0 = -0.92) => pezzo(rotazione([[0, z0], [1.05, z0], [1.42, z0 - 0.35], [1.42, z0 - 1.5], [0, z0 - 1.5]], a0, a1, 72, 'guscio'), opaco(0xe8c9a0));
const disegno = (f, R) => insieme(superficie(f, R, 0, 360), bordoFibre(f, R, 0, 360), STRATI.map(([a, b, c]) => parete(R, 0, 360, b, a, c)), pezzo(new CircleGeometry(R, 96).translate(0, 0, -0.92), opaco(0xead6c0)), nervoDietro(0, 360), vasi(f, R));
// Metà del fondo, tagliata lungo il meridiano del danno: in vista la faccia del taglio
function meta(f, R) {
  const a0 = DANNO, a1 = DANNO + 180, e = V(Math.cos(rad(a0)), Math.sin(rad(a0)), 0), n = V(Math.sin(rad(a0)), -Math.cos(rad(a0)), 0), U = R - 0.001;
  const alto = u => f.quota(e.x * u, e.y * u), disco = 1 / Math.hypot(e.x / DA, e.y / DB), D = f.s.d, lam = u => -0.62 - D * 0.42 + 0.2 * (u / disco) ** 2 * f.s.ripido - 0.0;
  const strato = (z1, z0, u0, u1, colore, av = 0, nn = 160) => { const pos = [], idx = []; for (let i = 0; i <= nn; i++) { const u = mix(u0, u1, i / nn), q = e.clone().multiplyScalar(u).addScaledVector(n, 0.002 + av); pos.push(q.x, q.y, z0(u), q.x, q.y, z1(u)); if (i) { const j = i * 2; idx.push(j - 2, j - 1, j, j, j - 1, j + 1); } } return pezzo(geo(pos, null, idx), opaco(colore)); };
  const k = v => () => v, lati = [[-U, -disco], [disco, U]], coni = u => 0.1 * Math.min(1, Math.abs(Math.abs(u) - disco) / 0.1);
  return insieme(superficie(f, R, a0, a1, 130, 170), bordoFibre(f, R, a0, a1), STRATI.map(([a, b, c]) => parete(R, a0, a1, b, a, c)), nervoDietro(a0, a1),
    lati.map(([a, b]) => [strato(alto, k(0), a, b, 0xf2c46a), STRATI.map(([z1, z0, c]) => strato(k(z1), k(z0), a, b, c))]),
    strato(alto, u => lam(u), -disco, disco, 0xf2c46a), strato(u => lam(u), u => lam(u) - 0.2, -disco, disco, 0xcbb79c, 0.002), serie(-0.8, 0.8, 9).map(u => strato(v => lam(v) - 0.01, v => lam(v) - 0.19, u * disco - 0.035, u * disco + 0.035, 0xe9c078, 0.004, 4)),
    strato(u => lam(u) - 0.2, k(-2.42), -disco, disco, 0xecd0a2), [-1, 1].map(s => strato(u => mix(-0.92, -1.27, Math.min(1, (Math.abs(u) - disco) / 0.4)), k(-2.42), s * disco, s * 1.42, 0xe3c199)),
    vasi(f, R, q => q.dot(n) < -0.03));
}
// dal fondo al banco: e → destra, vitreo → in alto, taglio → verso chi guarda
const inPiedi = (g, x = 0) => { const e = V(Math.cos(rad(DANNO)), Math.sin(rad(DANNO)), 0), z = V(0, 0, 1), n = V().crossVectors(e, z), o = insieme(g); g.applyMatrix4(new Matrix4().makeBasis(e, z, n).invert()); o.position.x = x; return o; };
const disteso = g => { g.rotation.x = -Math.PI / 2; return insieme(g); };
const sulFondo = (f, r, a, h = 0) => { const x = r * Math.cos(rad(a)), y = r * Math.sin(rad(a)); return V(x, y, f.quota(x, y) + h); };

export function disco() {
  const R = 2.7, f = { sano: fondo('sano'), iniziale: fondo('iniziale'), avanzato: fondo('avanzato') };
  const g = Object.fromEntries(Object.entries(f).map(([k, q]) => [k, disegno(q, R)]));
  g.iniziale.add(emorragia(f.iniziale, 241));
  const RS = 2.05, X = 2.35, sezione = insieme(inPiedi(meta(f.sano, RS), -X), inPiedi(meta(f.avanzato, RS), X));
  const vista = { largo: 8.4, basso: 5.9, giro: -10, alto: 12, punto: [0, 0, 0], dentro: true };
  return {
    gruppi: { ...g, sezione },
    viste: {
      sano: { ...vista, gruppo: 'sano', etichette: [
        ['Anello di tessuto nervoso', sulFondo(f.sano, 0.74, 228), [-0.24, 0.12]], ['Escavazione', V(-0.12, 0, -0.33), [-0.27, -0.02]], ['Fibre nervose', sulFondo(f.sano, 1.75, 127), [-0.22, -0.04]], ['Vasi', sulFondo(f.sano, 1.98, 46.5), [0.2, -0.03]]] },
      iniziale: { ...vista, gruppo: 'iniziale', etichette: [
        ['Anello assottigliato', sulFondo(f.iniziale, 0.88, 254), [0.32, 0.03]], ['Piccola emorragia', sulFondo(f.iniziale, 1.2, 241), [-0.27, -0.03]], ['Fibre perdute', sulFondo(f.iniziale, 1.95, 239), [-0.24, 0.06]], ['Escavazione', V(-0.1, 0.05, -0.5), [-0.27, -0.06]]] },
      avanzato: { ...vista, gruppo: 'avanzato', etichette: [
        ['Anello quasi scomparso', sulFondo(f.avanzato, 0.91, 255), [-0.27, 0.12]], ['Escavazione ampia', V(-0.25, 0.1, -0.74), [-0.27, -0.03]], ['I vasi si piegano sul bordo', sulFondo(f.avanzato, 0.86, 66), [0.27, -0.06]]] },
      sezione: { gruppo: 'sezione', dentro: true, largo: 10.4, basso: 5.2, giro: 0, alto: 24, punto: [0, -0.75, 0], etichette: [
        ['Sano', V(-X, 1.35, -1)], ['Danneggiato', V(X, 1.35, -1)], ['Fibre nervose', V(-X + 1.25, 0.09, 0.02), [0.13, -0.1]], ['Conca più profonda', V(X - 0.1, -0.74, 0), [-0.2, 0.2]], ['Nervo ottico', V(-X, -1.7, 0), [0.17, 0.05]]] },
    },
  };
}

// ═══ OCT ═══
export function oct(_, occhio, prof) {
  const LUCE = 0xff6b5a, RC = 1.73, ALT = 5.2;                               // cerchio di scansione di 3,46 mm; altezze del nastro ingrandite
  // ── La scansione: metà superiore dell'occhio tolta, fascio dalla pupilla al nervo ──
  // il taglio passa due millimetri sopra il nervo, così il cerchio e le linee della macula restano interi sulla retina
  const YN = -2.3, XM0 = -1.95, o = occhio([0, 180], true), nervo = o.getObjectByName('nervo'); nervo.position.set(2.8, YN, -13.8);      // occhio destro: nervo dal lato del naso
  const RR = 10.86, RL = RR - 0.33, sulla = (x, y) => V(x, y, -Math.sqrt(RL * RL - x * x - y * y)), retina = pezzo(rotazione([...serie(1.15, Math.PI, 60).map(t => P(RR, t)), ...serie(Math.PI, 1.15, 60).map(t => P(RR - 0.28, t))].map(([u, z]) => [Math.max(0, u), z]), 180, 360, 96), opaco(0xe39a55));
  const suRetina = (x, y, m) => { const c = sulla(x, y), n = c.clone().normalize().negate(), X = V(0, 1, 0).cross(n).normalize(); m.applyMatrix4(new Matrix4().makeBasis(X, V().crossVectors(n, X), n).setPosition(c)); return m; };
  const papilla = suRetina(2.6, YN, pezzo(new CircleGeometry(0.92, 48), new MeshBasicMaterial({ color: 0xffe9c4, side: DoubleSide }), 3)), macchia = suRetina(XM0, YN - 0.25, alone(1.3, 0x7a2f14, 0.75, new Matrix4()));
  const VERDE = 0x8dff9a, punta = a => sulla(2.6 + RC * Math.cos(a), YN + RC * Math.sin(a)), riga = k => sulla(XM0 + 2.5 * k, YN - 0.25);
  const filo = (p, chiuso, r, m) => pezzo(new TubeGeometry(new CatmullRomCurve3(p, chiuso), 120, r, 8, chiuso), m, 4);
  const cerchio = filo(serie(0, 2 * Math.PI * 59 / 60, 59).map(punta), true, 0.085, new MeshBasicMaterial({ color: LUCE }));
  const linee = [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8].map(d => filo(serie(-1, 1, 30).map(k => sulla(XM0 + 2.5 * k, YN - 0.25 + d)), false, d ? 0.045 : 0.11, new MeshBasicMaterial({ color: VERDE, transparent: true, opacity: d ? 0.75 : 1 })));
  const ingresso = V(-0.4, 0, 27), nodo = V(0.15, 0, 9.2);
  const fascio = [tratto(ingresso, nodo, 0.3, 0.3, luceM(LUCE, 0.75)), tratto(V(0, 0, 0), V(0, 1, 0), 0.16, 0.24, luceM(LUCE, 0.7))], lume = alone(0.75, 0xffffff, 1, new Matrix4());
  const versoY = V(0, 1, 0), punta2 = V();
  const mira = (q, colore) => { const d = punta2.subVectors(q, nodo), L = d.length(), t = fascio[1]; fascio.forEach(f => f.material.color.set(colore)); t.scale.set(1, L, 1); t.quaternion.setFromUnitVectors(versoY, d.normalize()); t.position.copy(nodo).addScaledVector(d, L / 2); lume.position.copy(q).addScaledVector(d, -0.1); lume.quaternion.setFromUnitVectors(V(0, 0, 1), V().copy(q).normalize().negate()); };
  mira(riga(-0.55), VERDE);
  const pezzoStrumento = insieme(pezzo(rotazione([[0, 27], [3.6, 27], [3.6, 27.5], [5.4, 29.4], [5.4, 35], [0, 35]], 0, 360, 72), nero()), pezzo(new TorusGeometry(3.7, 0.16, 12, 80).translate(0, 0, 27.1), metallo()), pezzo(new CircleGeometry(3.4, 64).translate(0, 0, 26.98), new MeshBasicMaterial({ color: 0x4a2a33, side: DoubleSide })));
  const scansione = insieme(o, retina, papilla, macchia, cerchio, linee, fascio, lume, pezzoStrumento);
  // ── Il cerchio srotolato in altezza: spessore delle fibre tutto intorno al nervo ──
  const R = 2.7, sano = fondo('sano'), malato = fondo('iniziale'), avanti = fondo('intermedio');
  const spess = f => a => f.spess(a, RC / 0.92) * ALT + 0.06, base = 0.3;
  const nastro = f => { const s = spess(f), pos = [], idx = [], n = 360, col = [], A = new Color(0xf6c558), B = new Color(0xc9502f), c = new Color(); for (let i = 0; i <= n; i++) { const a = i / n * 360, x = RC * Math.cos(rad(a)), y = RC * Math.sin(rad(a)), k = Math.min(1, f.s.perdita(a) * 1.35); pos.push(x, y, base, x, y, base + s(a)); c.copy(A).lerp(B, k); col.push(c.r, c.g, c.b, c.r, c.g, c.b); if (i) { const j = i * 2; idx.push(j - 2, j - 1, j, j, j - 1, j + 1); } }
    const g = geo(pos, null, idx); g.setAttribute('color', new Float32BufferAttribute(col, 3)); return pezzo(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, side: DoubleSide, depthWrite: true }), 4); };
  const cresta = (f, colore, r = 0.022) => pezzo(new TubeGeometry(new CatmullRomCurve3(serie(0, 354, 59).map(a => V(RC * Math.cos(rad(a)), RC * Math.sin(rad(a)), base + spess(f)(a))), true), 360, r, 8, true), new MeshBasicMaterial({ color: colore }), 5);
  const orma = f => pezzo(new TubeGeometry(new CatmullRomCurve3(serie(0, 354, 59).map(a => { const q = sulFondo(f, RC, a, 0.015); return q; }), true), 360, 0.02, 8, true), new MeshBasicMaterial({ color: LUCE }), 4);
  const banco = (f, extra) => disteso(insieme(disegno(f, R), orma(f), nastro(f), cresta(f, 0xfff0c0), extra));
  // ── Il cerchio srotolato, come nel referto: tempia, alto, naso, basso, tempia. Le due gobbe si vedono qui ──
  const XB = -3.35, LP = 6.2, HP = 11.5, MP = new Matrix4().makeRotationFromEuler(new Euler(-0.42, 0, 0)).setPosition(3.35, -0.75, 1.1);
  const srot = (u, h, z = 0) => V((u - 0.5) * LP, h, z).applyMatrix4(MP), ang = u => 180 - 360 * u, hp = f => u => f.spess(ang(u), RC / 0.92) * HP;
  const profilo = (f, prima) => {
    const h = hp(f), pos = [], idx = [], col = [], A = new Color(0xf6c558), B = new Color(0xc9502f), c = new Color(), n = 240;
    for (let i = 0; i <= n; i++) { const u = i / n; for (const y of [0, h(u)]) { const p = srot(u, y); pos.push(p.x, p.y, p.z); c.copy(A).lerp(B, Math.min(1, f.s.perdita(ang(u)) * 1.35)); col.push(c.r, c.g, c.b); } if (i) { const j = i * 2; idx.push(j - 2, j, j - 1, j, j + 1, j - 1); } }
    const g = geo(pos, null, idx); g.setAttribute('color', new Float32BufferAttribute(col, 3));
    const linea = (q, colore, r, z) => pezzo(new TubeGeometry(new CatmullRomCurve3(serie(0, 1, 90).map(u => srot(u, q(u), z))), 240, r, 8), new MeshBasicMaterial({ color: colore }), 5);
    return [pezzo(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), 3), linea(h, 0xfff0c0, 0.035, 0.02), linea(() => 0, 0xdfe7f2, 0.02, 0.02), prima && linea(hp(prima), 0x1f9bff, 0.055, 0.03),
      [0, 0.25, 0.5, 0.75, 1].map(u => tratto(srot(u, -0.14, 0.02), srot(u, 0.02, 0.02), 0.02, 0.02, new MeshBasicMaterial({ color: 0xdfe7f2 }), 5))];
  };
  // un punto percorre insieme il cerchio e il profilo srotolato
  const doppio = (f, prima, extra) => {
    const b = banco(f, extra); b.position.x = XB; const pallini = [0, 1].map(() => pezzo(new SphereGeometry(0.1, 20, 14), new MeshBasicMaterial({ color: 0xffffff }), 8));
    const muovi = t => { const u = t > 3.001 ? ((t - 3) / 9 + 0.2) % 1 : 0.2, a = rad(ang(u)); pallini[0].position.set(XB + RC * Math.cos(a), base + spess(f)(ang(u)), -RC * Math.sin(a)); pallini[1].position.copy(srot(u, hp(f)(u), 0.06)); }; muovi(0);
    return [insieme(b, profilo(f, prima), pallini), muovi];
  };
  const [gCerchio, muoviC] = doppio(sano), [gTempo, muoviT] = doppio(avanti, sano, cresta(sano, 0x1f9bff, 0.045));
  const lettere = ['T', 'S', 'N', 'I', 'T'].map((l, i) => [l, srot(i / 4, -0.42)]);
  // ── La macula in sezione: cellule ganglionari, meno in basso ──
  const RM = 2.6, fossa = r => 1 - Math.exp(-((r / 0.42) ** 2)), anello = r => Math.exp(-(((r - 1.0) / 0.62) ** 2));
  const perdM = (x, y, k) => k * liscio((-y + 0.05) / 0.45) * (0.72 * Math.exp(-(((Math.hypot(x, y) - 1.15) / 0.75) ** 2)));
  const strM = k => { const gc = (x, y) => { const r = Math.hypot(x, y); return 0.34 * fossa(r) * (0.28 + anello(r)) * (1 - perdM(x, y, k)); }, fb = (x, y) => 0.06 * liscio((Math.hypot(x, y) - 0.5) / 1.6) * (1 - perdM(x, y, k)), int = (x, y) => 0.06 + 0.24 * fossa(Math.hypot(x, y)); return { gc, fb, int }; };
  function macula(k, x0) {
    const { gc, fb, int } = strM(k), q = [[(x, y) => 0, 0], [(x, y) => 0.42, 0xc7613f], [(x, y) => 0.42 + int(x, y), 0xe08a5c], [(x, y) => 0.42 + int(x, y) + gc(x, y), 0xffcf5e], [(x, y) => 0.42 + int(x, y) + gc(x, y) + fb(x, y), 0xf7e3b0]];
    const cima = q.at(-1)[0], pos = [], idx = [], col = [], nr = 70, na = 110, A = new Color(0xd9683c), B = new Color(0x9b3520), c = new Color();
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const r = RM * i / nr, a = Math.PI / 2 - Math.PI * j / na, x = r * Math.cos(a), y = r * Math.sin(a); pos.push(x, y, cima(x, y)); c.copy(B).lerp(A, Math.min(1, r / 0.9)); col.push(c.r, c.g, c.b); if (i && j) { const m = i * (na + 1) + j; idx.push(m, m - 1, m - na - 1, m - 1, m - na - 2, m - na - 1); } }
    const g = geo(pos, null, idx); g.setAttribute('color', new Float32BufferAttribute(col, 3)); versoAlto(g);
    const facce = q.slice(1).map(([alto, colore], i) => { const pos = [], idx = []; for (let j = 0; j <= 200; j++) { const y = RM * (j / 100 - 1); pos.push(-0.002, y, q[i][0](0, y), -0.002, y, alto(0, y)); if (j) { const m = j * 2; idx.push(m - 2, m - 1, m, m, m - 1, m + 1); } } return pezzo(geo(pos, null, idx), opaco(colore)); });
    const sotto = [[-0.14, 0, 0x8e4630], [-0.5, -0.14, 0xead6c0]].map(([a, b, colore]) => { const p = geo([-0.002, -RM, a, -0.002, RM, a, -0.002, -RM, b, -0.002, RM, b], null, [0, 1, 2, 1, 3, 2]); return [pezzo(p, opaco(colore)), parete(RM, -90, 90, a, b, colore)]; });
    const cel = []; for (let i = 0; i < 230; i++) { const [h, w] = [12.9898, 78.233].map(k => { const x = Math.sin((i + 1) * k) * 43758.5453; return x - Math.floor(x); }), y = RM * 0.97 * (2 * w - 1), s = gc(0, y); if (s > 0.075) cel.push(V(-0.012, y, 0.42 + int(0, y) + s * (0.2 + 0.62 * h))); }
    const punti = new InstancedMesh(new SphereGeometry(0.026, 10, 8), opaco(0xb0641c), cel.length), M = new Matrix4(); cel.forEach((p, i) => punti.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z))); punti.frustumCulled = false;
    const tutto = insieme(pezzo(g, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.3, side: DoubleSide })), facce, sotto, punti, parete(RM, -90, 90, 0, 0.42, 0xc7613f));
    // alto a sinistra, basso a destra; il taglio (x = 0, si tiene x > 0) verso chi guarda
    tutto.applyMatrix4(new Matrix4().makeBasis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0))); const s = insieme(tutto); s.position.x = x0; return s;
  }
  const XM = 2.95, mac = insieme(macula(0, -XM), macula(1, XM));
  const vista = { dentro: true, largo: 13.7, basso: 6.4, giro: 0, alto: 36, punto: [0.2, 0.1, 0] };
  // prima un giro attorno al nervo, poi due passaggi sulla macula
  const giroLuce = t => { const c = t > 3.001 ? (t - 3) % 9 : 5; if (c < 4.5) mira(punta(Math.PI + c / 4.5 * 2 * Math.PI), LUCE); else mira(riga(-Math.cos((c - 4.5) / 4.5 * 2 * Math.PI)), VERDE); };
  return {
    gruppi: { scansione, cerchio: gCerchio, tempo: gTempo, macula: mac },
    viste: {
      scansione: { gruppo: 'scansione', dentro: true, largo: 32, basso: 22, giro: 34, alto: 46, punto: [0, -1.5, 0.5], anima: giroLuce, etichette: [
        ['Fascio di luce', V(-0.2, 0, 15), [0.12, 0.1]], ['Linee sulla macula', riga(-0.9), [-0.24, -0.1]], ['Cerchio attorno al nervo', punta(0.4), [0.12, -0.14]]] },
      cerchio: { ...vista, gruppo: 'cerchio', anima: muoviC, etichette: [
        ['Linea di scansione', V(XB + RC * Math.cos(rad(215)), 0.08, -RC * Math.sin(rad(215))), [-0.05, 0.2]], ['Gobba superiore', srot(0.2, hp(sano)(0.2)), [-0.02, -0.12]], ['Gobba inferiore', srot(0.8, hp(sano)(0.8)), [0.02, -0.24]], ...lettere] },
      tempo: { ...vista, gruppo: 'tempo', anima: muoviT, etichette: [
        ['Spessore di partenza', srot(0.76, hp(sano)(0.76)), [0.0, -0.14]], ['Spessore rimasto', srot(0.805, hp(avanti)(0.805) * 0.6), [-0.12, 0.27]], ...lettere] },
      macula: { gruppo: 'macula', dentro: true, largo: 12.6, basso: 5.4, giro: 0, alto: 24, punto: [0, 0.1, 0], etichette: [
        ['Sana', V(-XM, 1.75, -1.4)], ['Con glaucoma', V(XM, 1.75, -1.4)], ['alto', V(XM - 2.1, -0.95, 0)], ['basso', V(XM + 2.1, -0.95, 0)], ['alto', V(-XM - 2.1, -0.95, 0)], ['basso', V(-XM + 2.1, -0.95, 0)], ['Cellule ganglionari', V(-XM + 1.0, 0.9, 0.02), [0.05, 0.25]], ['Strato assottigliato', V(XM + 1.1, 0.78, 0.02), [-0.04, 0.19]], ['Centro della macula', V(-XM, 0.48, 0), [-0.06, 0.18]]] },
    },
  };
}

// ═══ Campo visivo ═══
export function campo(_, occhio) {
  // ── La cupola: il paziente guarda verso +z, quindi la sua destra (il lato temporale) è −x ──
  const RC = 46, o = pupillaNera(occhio(null, true)), dir = (x, y) => { const a = rad(x), b = rad(y); return V(-Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)); };
  o.getObjectByName('nervo').position.x = 2.8;
  const guscio = pezzo(rotazione([...serie(0, 1.12, 50).map(t => P(RC, t)), ...serie(1.12, 0, 50).map(t => P(RC + 1.4, t))], 0, 360, 120), opaco(0xb4bdc8, { roughness: 0.9 }));
  const righe = [[21, 9], [15, 15], [9, 21], [3, 27], [-3, 27], [-9, 21], [-15, 15], [-21, 9]].map(([y, m]) => [y, m]);
  const PUNTI = righe.flatMap(([y, m]) => serie(-m, m, m / 3).map(x => [x, y])).filter(([x]) => x < 27);          // griglia a 6°, 54 punti: i due in più dal lato del naso
  const spenti = new InstancedMesh(new SphereGeometry(0.42, 12, 10), new MeshBasicMaterial({ color: 0x4b586a }), PUNTI.length), M = new Matrix4(), su = q => dir(...q).multiplyScalar(RC - 0.3);
  PUNTI.forEach((q, i) => spenti.setMatrixAt(i, M.makeTranslation(...su(q)))); spenti.frustumCulled = false;
  const stimolo = insieme(pezzo(new SphereGeometry(1.15, 20, 14), new MeshBasicMaterial({ color: 0xffffff }), 9), alone(5.6, 0xffffe6, 1, new Matrix4(), { depthTest: false }), alone(3.4, 0xffffff, 1, new Matrix4(), { depthTest: false }));
  const posaS = q => { stimolo.position.copy(su(q)).multiplyScalar(0.985); stimolo.lookAt(0, 0, 0); }; posaS([15, 15]);
  const ORDINE = [31, 8, 45, 19, 3, 50, 26, 12, 38, 22, 5, 41, 16, 34, 48, 10];
  const animaS = t => { if (t <= 3.001) { posaS([15, 15]); stimolo.scale.setScalar(1); return; } const k = (t - 3) / 1.5, i = Math.floor(k), f = k - i; posaS(PUNTI[ORDINE[i % ORDINE.length] % PUNTI.length]); stimolo.scale.setScalar(f < 0.45 ? 0.55 + 0.45 * ((i * 0.618) % 1) : 0.001); };
  const mira = pezzo(new SphereGeometry(0.8, 20, 14).translate(0, 0, RC - 0.5), new MeshBasicMaterial({ color: 0xff8a1f }), 5), sguardo = tratto(V(0, 0, 13.4), V(0, 0, RC - 1), 0.1, 0.1, luceM(0xff9a3c, 0.75));
  const esame = insieme(o, guscio, spenti, stimolo, mira, sguardo);
  // ── La collina della visione, occhio destro: destra = lato temporale, dietro = alto; 1 unità = 3° ──
  const LIM = 30, H = 8.4, cieca = (x, y) => Math.exp(-((((x - 15.3) / 2.7) ** 2 + ((y + 1.6) / 3.5) ** 2) ** 2));
  const sana = (x, y) => { const e = Math.hypot(x, y); return Math.max(0, 0.76 - 0.0125 * e + 0.24 * Math.exp(-e / 6)) * (1 - 0.97 * cieca(x, y)); };
  // difetto arcuato: dalla macchia cieca gira sopra il centro e finisce di netto sul meridiano orizzontale nasale
  const arco = (x, y, [e0, e1], [a0, a1]) => { const e = Math.hypot(x, y), a = giro(x, y), s = (v, a, b) => liscio((v - a) / (b - a)); return y <= 0 && x < 8 ? 0 : s(e, e0 - 2, e0 + 2) * (1 - s(e, e1 - 2.5, e1 + 2.5)) * s(a, a0 - 12, a0 + 12) * (1 - s(a, a1, a1 + 0.6)) * liscio(y / 1.2); };
  const DIF = { sana: () => 0, iniziale: (x, y) => 0.68 * arco(x, y, [9, 20], [122, 180]), avanzata: (x, y) => Math.max(0.97 * arco(x, y, [5.5, 34], [40, 180]), 0.6 * liscio(y / 4) * liscio((Math.hypot(x, y) - 4) / 7)) };
  const RAMPA = [[0, 0x1b1f29], [0.18, 0x3a4152], [0.4, 0x8a7a66], [0.62, 0xd9b36a], [0.8, 0xf4dfae], [1, 0xfffaf0]].map(([k, c]) => [k, new Color(c)]);
  const tinta = v => { for (let i = 1; i < RAMPA.length; i++) if (v <= RAMPA[i][0]) return RAMPA[i - 1][1].clone().lerp(RAMPA[i][1], (v - RAMPA[i - 1][0]) / (RAMPA[i][0] - RAMPA[i - 1][0])); return RAMPA.at(-1)[1].clone(); };
  const RP = LIM / 3, val = d => (x, y) => sana(x, y) * (1 - d(x, y)) + 0.012, suC = (v, x, y, h = 0) => V(x / 3, v(x, y) * H + h, -y / 3);
  function collina(d) {
    const v = val(d), pos = [], col = [], idx = [], nr = 120, na = 360;
    // il meridiano nasale (180°) cade su una colonna: lì il gradino resta netto
    const ang = [...serie(0, 180, 180), ...serie(180.02, 360, 180)], m = ang.length;
    for (let i = 0; i <= nr; i++) ang.forEach((a, k) => { const r = LIM * i / nr, x = r * Math.cos(rad(a)), y = r * Math.sin(rad(a)), q = v(x, y), c = tinta(q); pos.push(x / 3, q * H, -y / 3); col.push(c.r, c.g, c.b); if (i && k) { const j = i * m + k; idx.push(j, j - 1, j - m, j - 1, j - m - 1, j - m); } });
    const g = geo(pos, null, idx); g.setAttribute('color', new Float32BufferAttribute(col, 3)); versoAlto(g, 1);
    const lp = [], lc = [], li = []; ang.forEach((a, k) => { const x = LIM * Math.cos(rad(a)), y = LIM * Math.sin(rad(a)), q = v(x, y), c = tinta(q).multiplyScalar(0.72); lp.push(x / 3, 0, -y / 3, x / 3, q * H, -y / 3); lc.push(c.r, c.g, c.b, c.r, c.g, c.b); if (k) { const j = k * 2; li.push(j - 2, j - 1, j, j, j - 1, j + 1); } });
    const lato = geo(lp, null, li); lato.setAttribute('color', new Float32BufferAttribute(lc, 3));
    const m1 = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: DoubleSide }), pt = new InstancedMesh(new SphereGeometry(0.085, 12, 10), new MeshBasicMaterial({ color: 0x20304f }), PUNTI.length);
    PUNTI.forEach(([x, y], i) => pt.setMatrixAt(i, M.makeTranslation(...suC(v, x, y, 0.04)))); pt.frustumCulled = false;
    const basam = pezzo(new CylinderGeometry(RP + 0.7, RP + 0.7, 0.3, 120).translate(0, -0.16, 0), opaco(0x8d99a8, { roughness: 0.7 }));
    return insieme(pezzo(g, m1), pezzo(lato, m1), pt, basam);
  }
  const vista = { largo: 29, basso: 21.2, giro: -14, alto: 42, punto: [0, 2.6, 0] }, v = Object.fromEntries(Object.entries(DIF).map(([k, d]) => [k, val(d)]));
  return {
    gruppi: { esame, ...Object.fromEntries(Object.entries(DIF).map(([k, d]) => [k, collina(d)])) },
    viste: {
      esame: { gruppo: 'esame', largo: 124, basso: 92, giro: 140, alto: 16, punto: [0, 0, 22], anima: animaS, etichette: [
        ['Cupola illuminata', dir(-38, 38).multiplyScalar(RC), [-0.2, -0.02]], ['Stimoli luminosi', su([15, 15]), [0.27, -0.09]], ['Punto da fissare', V(0, 0, RC - 0.5), [-0.27, 0.11]], ['Occhio esaminato', V(-9, -7, 0), [0.17, 0.06]]] },
      sana: { ...vista, gruppo: 'sana', etichette: [
        ['Centro: si vede meglio', suC(v.sana, 0, 0), [-0.2, -0.06]], ['Macchia cieca', V(5.1, 3.9, -0.2), [0.24, -0.07]], ['Periferia', suC(v.sana, -23, -9), [-0.14, 0.07]]] },
      iniziale: { ...vista, gruppo: 'iniziale', etichette: [
        ['Primo avvallamento', suC(v.iniziale, -12, 13), [-0.27, -0.06]], ['Centro conservato', suC(v.iniziale, 0, 0), [0.24, -0.13]], ['Macchia cieca', V(5.1, 3.9, -0.2), [0.24, -0.02]]] },
      avanzata: { ...vista, gruppo: 'avanzata', etichette: [
        ['Zona non più vista', suC(v.avanzata, -10, 20), [-0.27, -0.03]], ['Centro ancora conservato', suC(v.avanzata, 0, 0), [0.29, -0.13]], ['Metà inferiore', suC(v.avanzata, 8, -17), [0.25, 0.06]]] },
    },
  };
}
