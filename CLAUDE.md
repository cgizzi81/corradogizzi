# corradogizzi.it — convenzioni di progetto

Sito del Dott. Corrado Gizzi, oculista specializzato in glaucoma. Obiettivo dichiarato:
diventare il riferimento regionale per il glaucoma in Emilia-Romagna, superando in
ranking i profili di terze parti (ilmiodottore.it e simili) sul nome del dottore e
su "glaucoma" + area geografica.

## Stack

Sito statico multi-pagina in HTML/CSS/JS vanilla. Nessuna build, nessuna dipendenza.

- Hosting **Netlify**, deploy automatico a ogni push su `main`
- Form contatti: **Netlify Forms**
- Prenotazioni: doppio widget **Calendly** (Bologna `corradogizzi-info/30min`, Faenza `corradogizzi/30min`)
- DNS su nameserver **Aruba** (non trasferiti a Netlify): record A + CNAME `www`.
  Non toccare il DNS senza verificare l'impatto sulle email del dominio.

## Dove sta cosa

| Cosa cambiare | File |
|---|---|
| Testi, titoli, contenuti di una pagina | il relativo `.html` |
| Colori, font, spaziature, layout | `css/style.css` |
| Voci di menu e footer | `js/layout.js` |
| Comportamenti (menu mobile, FAQ, form, reveal) | `js/main.js` |

Nav e footer sono iniettati da `js/layout.js` via `injectLayout('<chiave-pagina>')`,
chiamato in fondo al `<body>` di ogni pagina. Le voci stanno nell'array `NAV_PAGES`;
una voce con `children` diventa un menu a tendina.

Il secondo argomento (`'../'`) non serve più ed è ignorato: resta accettato solo per
non dover toccare le chiamate già scritte in fondo alle pagine.

Nelle pagine in sottocartella ricordarsi il `../` su CSS, JS e immagini della pagina —
nav e footer invece usano percorsi assoluti.

### I link interni vanno alla forma canonica

Un link a `/chirurgia/index.html` fa scansionare a Google un duplicato di
`/chirurgia/`, che poi scarta: è ciò che Search Console segnala come
**«Pagina alternativa con tag canonical appropriato»**. Non è un errore grave — il
canonical sta facendo il suo lavoro — ma è budget di scansione buttato.

Quindi: **mai linkare `index.html`**. La home è `/`, le sezioni sono `/chirurgia/`,
`/laser/`, `/blog/`, le landing sono `/glaucoma-bologna/` e così via. `netlify.toml`
tiene comunque dei 301 da `/…/index.html` alla forma canonica, per gli URL che Google
avesse già scoperto.

## Il blog (Eleventy)

Il blog è **l'unica parte del sito generata da una build**. Tutto il resto resta HTML
scritto a mano.

```
_blog/                  sorgenti — si modifica questo
  index.njk             indice del blog
  _includes/base.njk    template dell'articolo (head, schema, avvertenza, CTA)
  posts/*.md            un file Markdown per articolo
  posts/posts.json      impostazioni comuni a tutti i post
blog/                   output generato — in .gitignore, non si modifica
```

`npm run build` (cioè `eleventy`) rigenera `blog/`. Netlify lo esegue a ogni deploy:
i sorgenti sono versionati, l'output no. Se la build fallisce Netlify **non pubblica**
e lascia online il deploy precedente, quindi un errore nel blog non può mandare giù
il sito.

Front matter di un articolo:

```yaml
---
title: "Titolo mostrato come H1 e usato come <title>"
descrizione: "140-160 caratteri, diventa meta description, sommario e og:description"
date: 2026-08-01
etichetta: "Approfondimento"   # opzionale — vedi sotto
tema: capire                   # capire | cure | vita | rischio: sezione dell'indice
collegati: [miopia-glaucoma]   # fino a 3 slug per «Continua a leggere»
bozza: true      # finché è true: noindex + banner "bozza", fuori da collections.posts
---
```

Il `<title>` non porta il suffisso col nome del dottore: i titoli degli articoli sono
già lunghi e lo sfonderebbero. Se serve un titolo diverso da quello in pagina, si usa
`titoloSeo` nel front matter.

**`bozza: true` è il default** (impostato in `posts/posts.json`): un articolo nasce non
indicizzato e viene aperto a Google solo quando Corrado lo approva, togliendo il campo.

**`etichetta`** è opzionale e a testo libero, ma per coerenza visiva si usano solo tre
valori: **Novità**, **Approfondimento**, **Curiosità**. Compare come badge (classe
`.post-label` in `css/style.css`) solo nell'hero dell'articolo, in
`_blog/_includes/base.njk`, con uno stile inline diverso, perché
l'hero ha sfondo navy e il badge di base è pensato per sfondo chiaro. Se un articolo
non ha `etichetta`, il badge semplicemente non compare.

**`tema`** decide in quale sezione dell'indice va l'articolo (elenco `TEMI` nella
configurazione di Eleventy); se manca, finisce in fondo sotto «Altri articoli».
L'ultimo articolo pubblicato va da solo in evidenza, una bozza mai.
**`collegati`** sono gli articoli di «Continua a leggere», scelti a mano; se manca si
usano quelli dello stesso tema. Uno slug sbagliato o una bozza vengono saltati.

## Sezioni di contenuto clinico

```
diagnostica/ → index (indice) + una pagina per esame
chirurgia/   → index (indice) + una pagina per procedura
laser/       → index (indice) + una pagina per trattamento
```

Esami previsti: OCT, campo visivo, pachimetria, gonioscopia.
Procedure previste: trabeculectomia, impianti drenanti, MIGS, MIBS.
Laser previsti: SLT, iridotomia YAG, ciclofotocoagulazione a diodo.

Le tre sezioni stanno sotto la voce di menu **«Diagnosi e cure»** in `NAV_PAGES`. Le
pagine di dettaglio hanno una chiave `injectLayout` propria (`mibs`, `slt`, …): vanno
elencate nel campo `interne` della voce figlia, altrimenti il menu non segnala in quale
sezione ci si trova.

**Le pagine cliniche nascono con `<meta name="robots" content="noindex, follow">`
e restano fuori dalla `sitemap.xml` finché Corrado non le ha revisionate.** Il
contenuto medico non validato non deve essere indicizzato: la pagina è comunque
raggiungibile al suo URL reale, così la revisione avviene sul sito vero.
Alla validazione: togliere il `noindex`, togliere il commento «BOZZA DA REVISIONARE»
e aggiungere la riga in `sitemap.xml`.

## Il flusso di lavoro: ramo di revisione, poi produzione

Netlify fattura a **crediti**: un deploy di produzione ne costa **15**, mentre i deploy
di **branch e le anteprime non sono conteggiati**. Con un tetto di circa 300 crediti al
mese, pubblicare a ogni correzione consumerebbe il budget in due settimane.

Quindi:

```
ramo "revisione"  →  https://revisione--corrado-gizzi.netlify.app  →  gratis
      ↓  solo a blocco approvato
main              →  https://corradogizzi.it                       →  15 crediti
```

Le correzioni si accumulano su `revisione`, Corrado le rivede all'indirizzo del ramo, e
si porta su `main` un blocco completo alla volta. Il sito Netlify si chiama
`corrado-gizzi`.

**I deploy di anteprima sono una copia integrale e scansionabile del sito su un secondo
host.** Verificato il 12 agosto 2026: Netlify non aggiunge alcun `X-Robots-Tag` e serve
il `robots.txt` di produzione. Per questo `tools/anteprime-noindex.mjs` gira prima di
Eleventy e, quando la variabile `CONTEXT` di Netlify è diversa da `production`, scrive un
`_headers` con `X-Robots-Tag: noindex` e un `robots.txt` con `Disallow: /`. In produzione
e in locale non tocca niente. `_headers` è in `.gitignore`: lo genera la build.

## Regole SEO — da rispettare su ogni pagina nuova

Il dominio canonico è **`https://corradogizzi.it`** senza `www`: `netlify.toml`
redirige `www` → apex con un 301. Ogni URL scritto a mano (canonical, og:url,
sitemap, `@id` dello schema) deve usare la forma senza `www`, altrimenti si crea
una catena di redirect che diluisce il ranking.

Ogni nuova pagina indicizzabile richiede:

1. `<title>` sotto i ~60 caratteri, con la keyword prima del nome del dottore
2. `<meta name="description">` di 140-160 caratteri, scritta per il click non per il crawler
3. `<link rel="canonical">` assoluto
4. blocco Open Graph completo (`og:site_name`, `og:locale`, `og:title`, `og:description`, `og:type`, `og:url`, `og:image`) + `twitter:card`
5. le due righe dei caratteri: `<link rel="preload" href="/assets/fonts/lato-400.woff2" …>` e `<link rel="stylesheet" href="/css/caratteri.css">`, prima di `style.css`. I caratteri stanno sul sito: **mai** ricollegarli a Google, la privacy policy dichiara che non riceve nulla
6. JSON-LD in `@graph` con almeno un `BreadcrumbList`
7. una riga in `sitemap.xml`

Le pagine non indicizzabili (es. `grazie.html`) vanno con
`<meta name="robots" content="noindex, follow">`, fuori dalla sitemap e in `Disallow` nel `robots.txt`.

### Blocco autore (E-E-A-T)

Ogni pagina di contenuto clinico porta in fondo, **prima della CTA finale**, un blocco
`.autore` con foto, nome, credenziali e data di ultima revisione. Va scritto in **HTML
statico**, non iniettato da JavaScript: è il segnale con cui Google distingue un
contenuto medico firmato da uno anonimo, e deve esserci anche senza rendering.

Nei dati strutturati gli corrispondono `reviewedBy` (già presente) e `lastReviewed`
sul nodo `MedicalWebPage`. **Le due cose vanno aggiornate insieme**: se si rivede il
testo di una pagina, si aggiorna la data sia nel blocco visibile sia in `lastReviewed`,
altrimenti Google legge una data e il paziente ne vede un'altra.

Il blocco usa lo stesso sfondo della sezione che lo precede, con `padding-top:0`, così
si legge come continuazione del contenuto e non come una fascia a sé.

Pagine che lo portano: `pazienti.html`, tutte quelle in `chirurgia/` e `laser/`, e ogni
articolo del blog tramite `_blog/_includes/base.njk`.

### Favicon

Il logo è un occhio composto da linee sottilissime: rasterizzato a 16 px diventa una
macchia grigia, a 32 px produce moiré. Le icone piccole usano quindi un **mark
semplificato** (`assets/favicon.svg`: disco oro con l'apertura a mandorla in navy), che
ne conserva la geometria ma sopravvive alle dimensioni minime; le icone grandi
(apple-touch, 192, 512) usano invece il **logo reale** in oro su fondo navy, perché a
quelle misure le linee si leggono.

I `<link>` della favicon usano percorsi **assoluti dalla radice** (`/favicon.ico`), a
differenza del resto del sito: così l'unico blocco vale identico anche per le pagine in
sottocartella. Va copiato nell'`<head>` di ogni pagina nuova.

`favicon-192.png` è la più grande delle icone **ricavate dal mark semplificato**, ed è
quella che si vuole far scegliere a Google nei risultati di ricerca. Non va confusa con
`icon-192.png`, che serve al manifest e porta il **logo reale**: a dimensione di favicon
quelle linee sottili diventano illeggibili, ed è esattamente il motivo per cui il mark
semplificato esiste. Se un giorno si rigenera, la fonte è `assets/favicon.svg`.

### Orari: due punti da tenere allineati

Gli orari degli ambulatori compaiono in **due posti che vanno aggiornati insieme**:

1. le tabelle `.orari-table` in `ambulatori.html` (quello che legge il paziente)
2. gli `openingHoursSpecification` nei nodi `Physician`, presenti **sia** in
   `ambulatori.html` **sia** in `index.html` (quello che legge Google)

Stato al 6 agosto 2026: **Faenza il lunedì 15:00–19:00, Bologna il mercoledì
15:00–19:00.** Sono gli unici due mezzi giornate di attività libero-professionale.
Fino a quella data il sito dichiarava giorni diversi e invertiti fra le due sedi
(Bologna lun/mer/ven, Faenza mar/gio): un dato ereditato e mai verificato.

Se gli orari cambiano vanno cambiati in tre punti, o Google mostrerà "Aperto ora"
quando l'ambulatorio è chiuso. Quando ci sarà il Google Business Profile diventeranno
quattro: anche la scheda GBP deve dire la stessa cosa.

### Identificatori dello schema — riusare, non duplicare

Le entità hanno `@id` stabili e vanno referenziate, mai ridefinite per intero:

- `https://corradogizzi.it/#corrado-gizzi` — la persona
- `https://corradogizzi.it/#website` — il sito
- `https://corradogizzi.it/ambulatori.html#bologna` — sede Bologna (`Physician`)
- `https://corradogizzi.it/ambulatori.html#faenza` — sede Faenza (`Physician`)

Le due sedi sono modellate come due `Physician` distinti perché rispecchiano le due
schede Google Business Profile previste, una per città: schema e GBP devono raccontare
la stessa cosa, o il segnale locale si indebolisce.

## Accessibilità — i pazienti sono in larga parte anziani

Il contrasto non è un dettaglio estetico su questo sito.

- `--gold` (`#b8962e`) è **decorativo**: linee, bordi, sfondi, e testo su navy.
  Su fondo chiaro dà 2,66:1, sotto il minimo WCAG di 4,5:1.
- `--gold-deep` (`#7f6720`) è la variante **per il testo su fondo chiaro**: link inline,
  `.section-label`, `.btn-outline`. Passa 4,5:1 su crema, bianco, gold-pale e gray-100.
- I bottoni oro portano testo **navy**, non bianco: bianco su oro è 2,82:1.

**Nessun testo sotto i 14 px** (`.875rem`), etichette comprese, dal 25/12/2026.

Prima di introdurre una nuova combinazione di colori, verificane il rapporto.
Ogni controllo interattivo deve avere stato di focus visibile, `aria-expanded`
sincronizzato dove apre/chiude qualcosa, e nome accessibile.

## Schede, icone e decorazioni (dal 25/12/2026)

- **Niente emoji come icone**: si usa `assets/icone.svg`, con
  `<svg class="ico" aria-hidden="true"><use href="/assets/icone.svg#goccia"/></svg>`.
- `.section-label` e `.gold-line` stanno **solo nell'apertura di pagina** (`.page-hero`),
  non sopra ogni titolo di sezione. Niente bordi laterali colorati sulle schede.
- Sezione di solo testo: `<div class="container affianca">` con `.section-header` e il `div`
  del testo; da desktop il titolo va a sinistra e il testo a destra.
- Schede affiancate: `grid-2 grid-2--pari` (o `grid-3 grid-2--pari`), così hanno la stessa altezza.

## Divisione dei compiti

- **Corrado**: contenuti testuali, correzioni cliniche e di dato, supervisione grafica.
  La precisione clinica e anatomica è essenziale — nel dubbio, chiedere.
- **Claude Code**: modifiche strutturali, nuove sezioni, SEO tecnica, integrazione
  illustrazioni, sviluppo. Le prime bozze dei testi le scrive Claude, Corrado revisiona.

Contenuti verso i pazienti **sempre in italiano**: l'approccio bilingue è stato provato
e abbandonato.

## Note operative

- Procedere per passi, avvisando prima di push che vanno in produzione (Netlify
  pubblica a ogni push su `main`).
- Il repo va tenuto **fuori dai percorsi sincronizzati di Google Drive**: il file
  locking di Drive corrompe `.git`. GitHub è l'unico punto di sincronizzazione
  affidabile tra il clone sul NAS e quello su Windows.
