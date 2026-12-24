// Visore 3D dello XEN63: sorgente di js/xen3d.js (si ricostruisce con costruisci.mjs).
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, Float32BufferAttribute, Mesh, Group,
  MeshPhysicalMaterial, MeshBasicMaterial, LineBasicMaterial, LineSegments, CylinderGeometry,
  SphereGeometry, InstancedMesh, Matrix4, DirectionalLight, PMREMGenerator, Vector3, DoubleSide,
  SRGBColorSpace, ACESFilmicToneMapping,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const L = 6, R = 0.085, r = 0.0315;           // mm: lunghezza, raggio esterno, raggio del lume
const rad = g => g * Math.PI / 180;

// largo, basso: mm che devono starci in orizzontale e in verticale. giro/alto: angoli della camera attorno al punto guardato.
const VISTE = {
  intero:    { largo: 5.9, basso: 1.5, giro: 38, alto: 20, punto: [0.55, -0.05, 0] },
  estremita: { largo: 0.52, basso: 0.42, giro: 58, alto: 14, punto: [L / 2 - 0.02, 0, 0] },
  interno:   { largo: 1.05, basso: 0.4, giro: 24, alto: 36, punto: [L / 2 - 0.42, 0, 0] },
};

const geometria = g => {
  const b = new BufferGeometry();
  b.setAttribute('position', new Float32BufferAttribute(g.pos, 3));
  b.setAttribute('normal', new Float32BufferAttribute(g.nor, 3));
  return b;
};

export function avvia(radice) {
  const palco = radice.querySelector('.xen3d-palco');
  const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });   // senza WebGL lancia: resta la foto
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  const tela = renderer.domElement;
  tela.tabIndex = 0;
  tela.setAttribute('role', 'img');
  tela.setAttribute('aria-label', 'Modello 3D dello XEN63. Si ruota trascinando o con le frecce della tastiera.');

  const scena = new Scene(), camera = new PerspectiveCamera(24, 1, 0.01, 60);
  const pm = new PMREMGenerator(renderer);
  scena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scena.environmentIntensity = 0.38;
  const luce = new DirectionalLight(0xfff1d6, 1.5);
  luce.position.set(2, 5, 4);
  scena.add(luce);

  const gelatina = new MeshPhysicalMaterial({ color: 0xd9962c, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, side: DoubleSide });
  const intero = new Mesh(geometria(INTERO), gelatina), aperto = new Mesh(geometria(APERTO), gelatina);
  scena.add(intero, aperto);

  // Umor acqueo: una colonna trasparente e delle particelle che la percorrono (illustrative)
  const acqua = new Group();
  const colonna = new Mesh(new CylinderGeometry(r * 0.97, r * 0.97, L, 40, 1).rotateZ(Math.PI / 2),
    new MeshPhysicalMaterial({ color: 0x2f9fd6, roughness: 0.15, transparent: true, opacity: 0.62, depthWrite: false }));
  const N = 150, gocce = new InstancedMesh(new SphereGeometry(0.0034, 10, 8), new MeshBasicMaterial({ color: 0xeafaff }), N);
  gocce.frustumCulled = false;
  const semi = Array.from({ length: N }, (_, i) => {
    const d = Math.sqrt((i * 0.618034) % 1) * 0.86, a = i * 2.399963;
    return { x: (i * 0.7548777) % 1, y: Math.cos(a) * d * r, z: Math.sin(a) * d * r, v: 1 - d * d * 0.85 };  // più veloci al centro
  });
  gocce.renderOrder = 2; gocce.material.transparent = true;   // sopra la colonna, non tinte da lei
  acqua.add(colonna, gocce);
  scena.add(acqua);

  // Quote
  const segmenti = p => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p.flat(), 3));
    return new LineSegments(g, new LineBasicMaterial({ color: 0xd4af50 }));
  };
  const x = L / 2, y1 = -0.2, y2 = R + 0.035, y3 = -R - 0.035;
  const quote = [
    { vista: 'intero', testo: '6 mm', ancora: [0, y1 - 0.12, 0], linea: segmenti([[-x, y1, 0], [x, y1, 0], [-x, y1 - 0.06, 0], [-x, y1 + 0.06, 0], [x, y1 - 0.06, 0], [x, y1 + 0.06, 0]]) },
    { vista: 'estremita', testo: 'Diametro 0,17 mm', ancora: [x, y2 + 0.022, 0], linea: segmenti([[x, y2, -R], [x, y2, R], [x, 0, -R], [x, y2 + 0.01, -R], [x, 0, R], [x, y2 + 0.01, R]]) },
    { vista: 'estremita', testo: 'Lume 0,063 mm', ancora: [x, y3 - 0.022, 0], linea: segmenti([[x + 0.001, y3, -r], [x + 0.001, y3, r], [x + 0.001, 0, -r], [x + 0.001, y3 - 0.01, -r], [x + 0.001, 0, r], [x + 0.001, y3 - 0.01, r]]) },
  ];
  for (const q of quote) {
    scena.add(q.linea);
    q.el = Object.assign(document.createElement('span'), { className: 'xen3d-quota', textContent: q.testo });
    palco.append(q.el);
  }

  let vista = 'intero', zoom = 1, zoomA = 1;
  const ora = { ...VISTE.intero, punto: new Vector3(...VISTE.intero.punto) };
  const meta = { ...VISTE.intero, punto: ora.punto.clone() };
  let larg = 1, alt = 1, inVista = true, attivo = false, prima = 0, tempo = 0;
  let giraFino = fermo ? 0 : 4.5;            // un accenno di rotazione, poi si ferma da sola

  const chiedi = () => { if (!attivo) { attivo = true; prima = 0; requestAnimationFrame(passo); } };

  function mostra(nome) {
    vista = nome; zoomA = 1; giraFino = 0;
    const v = VISTE[nome];
    Object.assign(meta, { largo: v.largo, basso: v.basso, giro: v.giro, alto: v.alto });
    meta.punto.set(...v.punto);
    intero.visible = nome !== 'interno';
    aperto.visible = acqua.visible = nome === 'interno';
    for (const q of quote) q.linea.visible = q.vista === nome;
    radice.querySelectorAll('[data-vista]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === nome)));
    radice.querySelectorAll('[data-testo]').forEach(t => { t.hidden = t.dataset.testo !== nome; });
    chiedi();
  }

  const m = new Matrix4(), p = new Vector3();
  function disegna() {
    const mezzo = Math.tan(rad(camera.fov / 2));
    const d = Math.max(ora.largo / camera.aspect, ora.basso) / 2 / mezzo * zoom, g = rad(ora.giro), a = rad(ora.alto);
    camera.position.set(Math.sin(g) * Math.cos(a) * d, Math.sin(a) * d, Math.cos(g) * Math.cos(a) * d).add(ora.punto);
    camera.near = d / 50; camera.far = d * 6 + 10;
    camera.updateProjectionMatrix();
    camera.lookAt(ora.punto);
    if (acqua.visible) {
      semi.forEach((s, i) => gocce.setMatrixAt(i, m.makeTranslation(((s.x + tempo * 0.045 * s.v) % 1 - 0.5) * L, s.y, s.z)));
      gocce.instanceMatrix.needsUpdate = true;
    }
    renderer.render(scena, camera);
    for (const q of quote) {
      p.set(...q.ancora).project(camera);
      q.el.style.opacity = q.vista === vista ? 1 : 0;
      q.el.style.transform = `translate(-50%,-50%) translate(${((p.x + 1) / 2 * larg).toFixed(1)}px,${((1 - p.y) / 2 * alt).toFixed(1)}px)`;
    }
  }

  function passo(t) {
    const dt = prima ? Math.min((t - prima) / 1000, 0.05) : 0.016;
    prima = t;
    if (giraFino > 0) { giraFino -= dt; meta.giro -= dt * 5; }
    const k = fermo ? 1 : 1 - Math.exp(-dt * 5);
    let resto = 0;
    for (const c of ['largo', 'basso', 'giro', 'alto']) { const e = meta[c] - ora[c]; ora[c] += e * k; resto = Math.max(resto, Math.abs(e)); }
    resto = Math.max(resto, ora.punto.distanceTo(meta.punto) * 10, Math.abs(zoomA - zoom) * 10);
    ora.punto.lerp(meta.punto, k);
    zoom += (zoomA - zoom) * k;
    const scorre = vista === 'interno' && !fermo;
    if (scorre) tempo += dt;
    disegna();
    if (inVista && (resto > 0.01 || scorre || giraFino > 0)) requestAnimationFrame(passo); else attivo = false;
  }

  // Trascinamento: in orizzontale ruota, in verticale col dito si continua a scorrere la pagina
  let giu = null;
  const ruota = (dx, dy) => { giraFino = 0; meta.giro -= dx; meta.alto = Math.max(-80, Math.min(80, meta.alto + dy)); chiedi(); };
  tela.addEventListener('pointerdown', e => { giu = [e.clientX, e.clientY]; tela.setPointerCapture(e.pointerId); });
  tela.addEventListener('pointermove', e => {
    if (!giu) return;
    ruota((e.clientX - giu[0]) * 0.4, (e.clientY - giu[1]) * 0.4);
    giu = [e.clientX, e.clientY];
  });
  for (const f of ['pointerup', 'pointercancel']) tela.addEventListener(f, () => { giu = null; });
  tela.addEventListener('keydown', e => {
    const s = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
    if (s) { e.preventDefault(); ruota(...s); }
  });
  radice.querySelectorAll('[data-vista]').forEach(b => b.addEventListener('click', () => mostra(b.dataset.vista)));
  radice.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => {
    giraFino = 0; zoomA = Math.max(0.35, Math.min(2.2, zoomA * +b.dataset.zoom)); chiedi();
  }));

  new ResizeObserver(() => {
    larg = palco.clientWidth; alt = palco.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(larg, alt, false);
    camera.aspect = larg / alt;
    chiedi();
  }).observe(palco);
  new IntersectionObserver(v => { inVista = v[0].isIntersecting; if (inVista) chiedi(); }).observe(palco);

  palco.prepend(tela);
  mostra('intero');
  giraFino = fermo ? 0 : 4.5;
  radice.classList.add('xen3d--pronto');
}
