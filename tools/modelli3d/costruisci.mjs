// Ricostruisce js/modelli3d.js (il visore) e assets/3d/*.json (le geometrie).
// Gli STL vengono dai progetti Claude 3D Builds, esportati ingranditi (a grandezza reale la
// tolleranza dell'esportazione li renderebbe sfaccettati): qui si riportano in millimetri veri.
// Three.js ed esbuild NON stanno in package.json, perché Netlify li installerebbe a ogni
// deploy: si installano altrove e si passa quella cartella.
//   mkdir /tmp/b && cd /tmp/b && npm init -y && npm i three@0.188 esbuild
//   node tools/modelli3d/costruisci.mjs /tmp/b
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url)), radice = path.join(qui, '../..');
const dip = path.resolve(process.argv[2] ?? '');
const esbuild = createRequire(path.join(dip, 'package.json'))('esbuild');

const MODELLI = {
  xen63: { intero: ['xen63.stl', 100], aperto: ['xen63-aperto.stl', 100] },
  preserflo: { intero: ['preserflo.stl', 100], aperto: ['preserflo-aperto.stl', 100] },
  istent: { intero: ['istent.stl', 10], aperto: ['istent-aperto.stl', 10] },
  paul: { piatto: ['paul-piatto.stl', 2], tubo: ['paul-tubo.stl', 6] },
};

// STL binario → vertici unici con normali lisce (spigolo vivo oltre 32°), quantizzati a 16 bit
function leggi(nome, scala) {
  const b = fs.readFileSync(path.join(qui, 'stl', nome)), n = b.readUInt32LE(80), tri = [];
  for (let i = 0; i < n; i++) {
    const v = [0, 1, 2].map(j => [0, 1, 2].map(k => b.readFloatLE(84 + i * 50 + 12 + j * 12 + k * 4) / scala));
    const e = v[1].map((x, k) => x - v[0][k]), g = v[2].map((x, k) => x - v[0][k]);
    const c = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], m = Math.hypot(...c);
    if (m > 1e-14) tri.push({ v, n: c.map(x => x / m) });
  }
  const chiave = p => p.map(x => Math.round(x * 1e5)).join();
  const attorno = new Map();
  for (const t of tri) for (const p of t.v) { const k = chiave(p); (attorno.get(k) ?? attorno.set(k, []).get(k)).push(t); }
  const max = Math.max(...tri.flatMap(t => t.v.flat().map(Math.abs))), q = 32767 / max, taglio = Math.cos(32 * Math.PI / 180);
  const pos = [], nor = [], idx = [], visti = new Map();
  for (const t of tri) for (const [j, p] of t.v.entries()) {
    const s = [0, 0, 0];
    for (const a of attorno.get(chiave(p))) {
      if (a.n[0] * t.n[0] + a.n[1] * t.n[1] + a.n[2] * t.n[2] < taglio) continue;
      const i = a.v.findIndex(x => chiave(x) === chiave(p)), d = [1, 2].map(o => a.v[(i + o) % 3].map((x, k) => x - p[k]));
      const w = Math.acos(Math.max(-1, Math.min(1, (d[0][0] * d[1][0] + d[0][1] * d[1][1] + d[0][2] * d[1][2]) / (Math.hypot(...d[0]) * Math.hypot(...d[1]) || 1))));
      a.n.forEach((x, k) => { s[k] += x * w; });
    }
    const m = Math.hypot(...s) || 1, riga = [...p.map(x => Math.round(x * q)), ...s.map(x => Math.round(x / m * 32767))], k = riga.join();
    if (!visti.has(k)) { visti.set(k, pos.length / 3); pos.push(...riga.slice(0, 3)); nor.push(...riga.slice(3)); }
    idx.push(visti.get(k));
  }
  const b64 = a => Buffer.from(a.buffer).toString('base64');
  return { max, pos: b64(Int16Array.from(pos)), nor: b64(Int16Array.from(nor)), idx: b64(Uint16Array.from(idx)) };
}

const uscita = path.join(radice, 'assets/3d');
fs.mkdirSync(uscita, { recursive: true });
for (const [m, parti] of Object.entries(MODELLI)) {
  const o = Object.fromEntries(Object.entries(parti).map(([k, [f, s]]) => [k, leggi(f, s)]));
  fs.writeFileSync(path.join(uscita, m + '.json'), JSON.stringify(o));
}
// Profili dell'occhio: gli stessi della sezione dei depliant, sfoltiti (scarto massimo 0,008 mm)
const prof = JSON.parse(fs.readFileSync(path.join(qui, 'occhio-profili.json')));
const rdp = (p, e) => {
  if (p.length < 3) return p;
  const [a, z] = [p[0], p.at(-1)], L = Math.hypot(z[0] - a[0], z[1] - a[1]);
  let m = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = L < 1e-9 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((z[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (z[1] - a[1])) / L;
    if (d > m) { m = d; k = i; }
  }
  return m > e ? [...rdp(p.slice(0, k + 1), e).slice(0, -1), ...rdp(p.slice(k), e)] : [a, z];
};
const occhio = {};
for (const k of ['sclera', 'coroide', 'uvea', 'cornea', 'cristallino']) {
  const p = prof[k].map(([u, v]) => [u, v - prof.CY]);          // centro del globo nell'origine
  occhio[k] = rdp(p, 0.008).map(q => q.map(x => +x.toFixed(4)));
}
fs.writeFileSync(path.join(uscita, 'occhio.json'), JSON.stringify(occhio));

await esbuild.build({
  entryPoints: [path.join(qui, 'visore.js')], bundle: true, minify: true, format: 'esm', target: 'es2020',
  legalComments: 'inline', nodePaths: [path.join(dip, 'node_modules')], outfile: path.join(radice, 'js/modelli3d.js'),
});
for (const f of ['js/modelli3d.js', ...fs.readdirSync(uscita).filter(f => f.endsWith('.json')).map(f => 'assets/3d/' + f)]) console.log(f, fs.statSync(path.join(radice, f)).size);
