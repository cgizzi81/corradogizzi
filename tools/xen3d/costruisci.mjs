// Ricostruisce js/xen3d.js dal modello 3D Builds.
// Gli STL sono il modello CAD esportato in scala 100:1 (a grandezza reale, 0,17 mm,
// la tolleranza dell'esportazione lo renderebbe sfaccettato): qui si dividono per 100.
// Three.js ed esbuild NON stanno in package.json, perché Netlify li installerebbe a
// ogni deploy: si installano altrove e si passa quella cartella.
//   mkdir /tmp/b && cd /tmp/b && npm init -y && npm i three@0.188 esbuild
//   node tools/xen3d/costruisci.mjs /tmp/b
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const dip = path.resolve(process.argv[2] ?? '');
const esbuild = createRequire(path.join(dip, 'package.json'))('esbuild');

// STL binario → posizioni (Y in alto, mm) e normali lisce sulle due superfici cilindriche
function leggi(nome) {
  const b = fs.readFileSync(path.join(qui, nome)), n = b.readUInt32LE(80);
  const pos = [], nor = [];
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50, f = k => b.readFloatLE(o + k * 4);
    const N = [f(0), f(1), f(2)], v = [0, 1, 2].map(j => [f(3 + j * 3), f(4 + j * 3), f(5 + j * 3)]);
    const r = v.map(p => Math.hypot(p[1], p[2]));
    const cilindro = Math.abs(N[0]) < 0.01 && r.every(x => Math.abs(x - r[0]) < 0.02);
    for (const [j, p] of v.entries()) {
      let q = N;
      if (cilindro) { const s = Math.sign(p[1] * N[1] + p[2] * N[2]); q = [0, s * p[1] / r[j], s * p[2] / r[j]]; }
      pos.push(p[0] / 100, p[2] / 100, -p[1] / 100);
      nor.push(q[0], q[2], -q[1]);
    }
  }
  const arr = a => Array.from(a, x => +x.toFixed(5));
  return { pos: arr(pos), nor: arr(nor) };
}

await esbuild.build({
  entryPoints: [path.join(qui, 'visore.js')],
  bundle: true, minify: true, format: 'esm', target: 'es2020', legalComments: 'inline',
  nodePaths: [path.join(dip, 'node_modules')],
  define: { INTERO: JSON.stringify(leggi('xen63-intero.stl')), APERTO: JSON.stringify(leggi('xen63-aperto.stl')) },
  outfile: path.join(qui, '../../js/xen3d.js'),
});
console.log('js/xen3d.js', fs.statSync(path.join(qui, '../../js/xen3d.js')).size, 'byte');
