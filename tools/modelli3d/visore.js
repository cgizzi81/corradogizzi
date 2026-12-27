// Visore 3D dei dispositivi per il glaucoma: sorgente di js/modelli3d.js (si ricostruisce con costruisci.mjs).
import { WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial, MeshBasicMaterial, SphereGeometry, InstancedMesh, Matrix4, DirectionalLight, PMREMGenerator, Vector3, Group, CatmullRomCurve3, SRGBColorSpace, ACESFilmicToneMapping } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { decodifica, rad } from './forme.js';
import { creaOcchio, angoloFine } from './occhio.js';
import { DISPOSITIVI } from './dispositivi.js';
import { trabeculectomia } from './trabeculectomia.js';
import { slt, iridotomia, ciclo } from './laser.js';
import { tonometria, pachimetria, gonioscopia, disco, oct, campo } from './diagnostica.js';

const SCENE = { ...DISPOSITIVI, trabeculectomia, slt, iridotomia, ciclo, tonometria, pachimetria, gonioscopia, disco, oct, campo };

const scarica = nome => fetch(new URL(`../assets/3d/${nome}.json`, import.meta.url)).then(r => { if (!r.ok) throw new Error(nome); return r.json(); });
let profili;

// Particelle lungo un percorso: larghezza variabile, lente ai bordi, sfumate all'inizio e alla fine
function corrente({ punti, largo, n, v, r, sopra }) {
  const c = new CatmullRomCurve3(punti, false, 'centripetal'), K = 240, tab = Array.from({ length: K + 1 }, (_, i) => c.getPointAt(i / K));
  const nodi = punti.map((_, i) => i / (punti.length - 1)), u = tab.map((_, i) => c.getUtoTmapping(i / K));
  const lar = u.map(t => { const i = Math.min(nodi.length - 2, Math.floor(t * (nodi.length - 1))), k = t * (nodi.length - 1) - i; return largo[i] + (largo[i + 1] - largo[i]) * k; });
  const mesh = new InstancedMesh(new SphereGeometry(r, 10, 8), new MeshBasicMaterial({ color: 0xeafaff, transparent: true, depthTest: !sopra, depthWrite: false }), n);
  mesh.frustumCulled = false; mesh.renderOrder = 8;
  const semi = Array.from({ length: n }, (_, i) => {
    const d = Math.cbrt((i * 0.618034) % 1), a = i * 2.399963, z = 1 - 2 * ((i * 0.5698403) % 1), q = Math.sqrt(1 - z * z);
    return { x: (i * 0.7548777) % 1, o: new Vector3(q * Math.cos(a), q * Math.sin(a), z).multiplyScalar(d), v: 1 - d * d * 0.45 };
  });
  const m = new Matrix4(), p = new Vector3();
  return { mesh, muovi(tempo) {
    semi.forEach((s, i) => {
      const t = (s.x + tempo * v * s.v) % 1, k = Math.min(K - 1, Math.floor(t * K)), f = t * K - k;
      p.lerpVectors(tab[k], tab[k + 1], f).addScaledVector(s.o, lar[k] + (lar[k + 1] - lar[k]) * f);
      const e = Math.min(1, t / 0.05, (1 - t) / 0.08);
      mesh.setMatrixAt(i, m.makeScale(e, e, e).setPosition(p));
    });
    mesh.instanceMatrix.needsUpdate = true;
  } };
}

export async function avvia(radice) {
  const nome = radice.dataset.modello, palco = radice.querySelector('.modello3d-palco');
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });       // senza WebGL lancia: resta la foto
  const [dati, prof] = await Promise.all([nome in DISPOSITIVI ? scarica(nome) : {}, profili ??= scarica('occhio')]);
  const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  const tela = renderer.domElement;
  tela.tabIndex = 0;
  tela.setAttribute('role', 'img');
  tela.setAttribute('aria-label', `Modello 3D: ${radice.dataset.titolo}. Si ruota trascinando o con le frecce della tastiera.`);

  const scena = new Scene(), camera = new PerspectiveCamera(24, 1, 0.01, 60);
  scena.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scena.environmentIntensity = 0.38;
  const luce = new DirectionalLight(0xfff1d6, 1.5);
  scena.add(luce, luce.target);

  const geo = Object.fromEntries(Object.entries(dati).map(([k, g]) => [k, decodifica(g)]));
  const { gruppi, viste } = SCENE[nome](geo, (tolto, fine) => creaOcchio(prof, tolto, fine), angoloFine(prof));
  scena.add(...Object.values(gruppi));

  // Quote, etichette e correnti di ogni vista
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  palco.append(svg);
  for (const v of Object.values(viste)) {
    const seg = [...(v.guide ?? [])];
    for (const [a, b, t] of v.quote ?? []) seg.push([a, b], ...[a, b].map(p => [p.map((x, i) => x - t[i]), p.map((x, i) => x + t[i])]));
    for (const a of v.archi ?? []) for (let i = 1; i < a.length; i++) seg.push([a[i - 1], a[i]]);
    v.extra = new Group();
    if (seg.length) {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(seg.flat(2), 3));
      v.extra.add(new LineSegments(g, new LineBasicMaterial({ color: 0xd4af50 })));
    }
    v.correnti = (v.flussi ?? []).map(corrente);
    v.correnti.forEach(c => v.extra.add(c.mesh));
    scena.add(v.extra);
    v.scritte = (v.etichette ?? []).map(([testo, a, d]) => {
      const el = Object.assign(document.createElement('span'), { className: 'modello3d-quota', textContent: testo, hidden: true });
      palco.append(el);
      let linea;
      if (d) { linea = document.createElementNS('http://www.w3.org/2000/svg', 'path'); linea.style.display = 'none'; svg.append(linea); }
      return { el, linea, a: a.isVector3 ? a : new Vector3(...a), d };
    });
  }

  const prima = radice.querySelector('[data-vista]').dataset.vista;
  let vista = prima, zoom = 1, zoomA = 1;
  const ora = { ...viste[prima], punto: new Vector3(...viste[prima].punto) }, meta = { ...ora, punto: ora.punto.clone() };
  let larg = 1, alt = 1, inVista = true, attivo = false, ultimo = 0, tempo = 3;
  let giraFino = fermo ? 0 : 4.5;                                             // un accenno di rotazione, poi si ferma da sola
  const chiedi = () => { if (!attivo) { attivo = true; ultimo = 0; requestAnimationFrame(passo); } };

  function mostra(quale) {
    const foglio = !(quale in viste);                                          // «Il referto»: un foglio al posto del modello
    radice.classList.toggle('modello3d--foglio', foglio);
    radice.querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === quale)));
    radice.querySelectorAll('[data-testo]').forEach(t => { t.hidden = t.dataset.testo !== quale; });
    radice.querySelectorAll('[data-foglio]').forEach(f => { f.hidden = f.dataset.foglio !== quale; });
    if (foglio) return;
    const v = viste[quale], stessoPezzo = viste[vista].gruppo === v.gruppo;
    vista = quale; zoomA = 1; giraFino = 0;
    for (const c of ['largo', 'basso', 'giro', 'alto']) meta[c] = v[c];
    meta.punto.set(...v.punto);
    const nellOcchio = v.dentro || v.gruppo === 'occhio' || v.gruppo === 'punta', campo = !nellOcchio && !(nome in DISPOSITIVI);                                  // i tessuti opachi vogliono più luce del metallo e del silicone
    scena.environmentIntensity = nellOcchio ? 0.6 : campo ? 0.34 : 0.38; luce.intensity = nellOcchio ? 1.75 : campo ? 1.35 : 1.5;
    if (!stessoPezzo) {                                                        // cambia scala di molto: si riparte già vicini
      Object.assign(ora, { largo: v.largo * 1.35, basso: v.basso * 1.35, giro: v.giro - 14, alto: v.alto });
      ora.punto.copy(meta.punto); zoom = 1;
    }
    for (const [k, g] of Object.entries(gruppi)) g.visible = k === v.gruppo;
    for (const [k, w] of Object.entries(viste)) {
      w.extra.visible = k === quale;
      for (const s of w.scritte) { s.el.hidden = k !== quale; if (s.linea) s.linea.style.display = k === quale ? '' : 'none'; }
    }
    chiedi();
  }

  const p = new Vector3();
  function disegna() {
    const d = Math.max(ora.largo / camera.aspect, ora.basso) / 2 / Math.tan(rad(camera.fov / 2)) * zoom, g = rad(ora.giro), a = rad(ora.alto);
    camera.position.set(Math.sin(g) * Math.cos(a) * d, Math.sin(a) * d, Math.cos(g) * Math.cos(a) * d).add(ora.punto);
    camera.near = d / 40; camera.far = d * 4 + 40;
    camera.updateProjectionMatrix();
    camera.lookAt(ora.punto);
    // la luce segue la camera, un po' più in alto e a sinistra
    luce.target.position.copy(ora.punto);
    luce.position.set(-0.55, 0.9, 0.9).applyQuaternion(camera.quaternion).multiplyScalar(d).add(ora.punto);
    viste[vista].correnti.forEach(c => c.muovi(tempo));
    viste[vista].anima?.(tempo);                                               // impulsi del laser
    renderer.render(scena, camera);
    for (const s of viste[vista].scritte) {
      p.copy(s.a).project(camera);
      const x = (p.x + 1) / 2 * larg, y = (1 - p.y) / 2 * alt, w = s.el.offsetWidth / 2 + 6, h = s.el.offsetHeight / 2 + 4;
      const lx = s.d ? Math.max(w, Math.min(larg - w, x + s.d[0] * larg)) : x, ly = s.d ? Math.max(h, Math.min(alt - h, y + s.d[1] * larg)) : y;
      s.el.style.transform = `translate(-50%,-50%) translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)`;
      if (s.linea) {                                                           // dalla scritta (dal suo bordo) al punto
        const dx = x - lx, dy = y - ly, k = Math.min(1, 1 / Math.max(Math.abs(dx) / w, Math.abs(dy) / h, 1e-6));
        s.linea.setAttribute('d', `M${(lx + dx * k).toFixed(1)},${(ly + dy * k).toFixed(1)}L${x.toFixed(1)},${y.toFixed(1)}m-2.5,0a2.5,2.5 0 1,0 5,0a2.5,2.5 0 1,0 -5,0`);
      }
    }
  }

  function passo(t) {
    const dt = ultimo ? Math.min((t - ultimo) / 1000, 0.05) : 0.016;
    ultimo = t;
    if (giraFino > 0) { giraFino -= dt; meta.giro -= dt * 5; }
    const k = fermo ? 1 : 1 - Math.exp(-dt * 5);
    let resto = 0;
    for (const c of ['largo', 'basso', 'giro', 'alto']) { const e = meta[c] - ora[c]; ora[c] += e * k; resto = Math.max(resto, Math.abs(e) / (c === 'giro' || c === 'alto' ? 1 : meta[c] * 0.05)); }
    resto = Math.max(resto, ora.punto.distanceTo(meta.punto) / meta.largo * 100, Math.abs(zoomA - zoom) * 10);
    ora.punto.lerp(meta.punto, k);
    zoom += (zoomA - zoom) * k;
    const scorre = (viste[vista].correnti.length > 0 || !!viste[vista].anima) && !fermo;
    if (scorre) tempo += dt;
    disegna();
    if (inVista && (resto > 0.02 || scorre || giraFino > 0)) requestAnimationFrame(passo); else attivo = false;
  }

  // Trascinamento: in orizzontale ruota; col dito, in verticale si continua a scorrere la pagina
  let giu = null;
  const ruota = (dx, dy) => { giraFino = 0; meta.giro -= dx; meta.alto = Math.max(-80, Math.min(85, meta.alto + dy)); chiedi(); };
  tela.addEventListener('pointerdown', e => { giu = [e.clientX, e.clientY]; tela.setPointerCapture(e.pointerId); });
  tela.addEventListener('pointermove', e => { if (giu) { ruota((e.clientX - giu[0]) * 0.4, (e.clientY - giu[1]) * 0.4); giu = [e.clientX, e.clientY]; } });
  for (const f of ['pointerup', 'pointercancel']) tela.addEventListener(f, () => { giu = null; });
  tela.addEventListener('keydown', e => {
    const s = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
    if (s) { e.preventDefault(); ruota(...s); }
  });
  radice.querySelectorAll('[data-vista]').forEach(b => b.addEventListener('click', () => mostra(b.dataset.vista)));
  radice.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => { giraFino = 0; zoomA = Math.max(0.35, Math.min(2.2, zoomA * +b.dataset.zoom)); chiedi(); }));

  new ResizeObserver(() => {
    if (!palco.clientWidth) return;                                            // palco nascosto dal foglio
    larg = palco.clientWidth; alt = palco.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(larg, alt, false);
    camera.aspect = larg / alt;
    chiedi();
  }).observe(palco);
  new IntersectionObserver(v => { inVista = v[0].isIntersecting; if (inVista) chiedi(); }).observe(palco);

  palco.prepend(tela);
  mostra(prima);
  giraFino = fermo ? 0 : 4.5;
  radice.classList.add('modello3d--pronto');
}
