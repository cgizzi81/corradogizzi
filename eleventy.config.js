// Eleventy genera SOLO il blog. Tutto il resto del sito resta HTML statico
// scritto a mano nella radice del repository e non passa da qui.
//
//   _blog/          sorgenti (Markdown + template)  ← si modifica questo
//   blog/           output generato                 ← non si tocca, è in .gitignore
//
// Netlify esegue `npm run build` prima di pubblicare. Se la build fallisce,
// Netlify NON pubblica e lascia online la versione precedente: un errore nel
// blog non può quindi mandare giù il sito.

// Temi dell'indice, nell'ordine in cui compaiono. Ogni articolo dichiara il suo
// con `tema: capire` nel front matter; senza, o con un nome sbagliato, finisce
// in fondo sotto «Altri articoli», così non sparisce dall'indice.
const TEMI = [
  { id: 'capire', titolo: 'Capire la malattia e gli esami' },
  { id: 'cure', titolo: 'Laser e chirurgia' },
  { id: 'vita', titolo: 'La vita di tutti i giorni' },
  { id: 'rischio', titolo: 'Chi rischia di più' },
];

module.exports = function (eleventyConfig) {
  eleventyConfig.addCollection('posts', (collection) =>
    collection
      .getFilteredByGlob('_blog/posts/*.md')
      .filter((post) => !post.data.bozza)
      .sort((a, b) => b.date - a.date)
  );

  // Tutti i post, bozze incluse: l'indice le mostra marcate, così sono
  // revisionabili sul sito senza essere pubblicate come articoli veri.
  eleventyConfig.addCollection('postsConBozze', (collection) =>
    collection.getFilteredByGlob('_blog/posts/*.md').sort((a, b) => b.date - a.date)
  );

  // In evidenza va l'ultimo articolo pubblicato: una bozza mai.
  eleventyConfig.addFilter('inEvidenza', (posts) => posts.find((p) => !p.data.bozza));

  eleventyConfig.addFilter('perTema', (posts, escluso) => {
    const resto = posts.filter((p) => p !== escluso);
    const noti = TEMI.map((t) => t.id);
    return [
      ...TEMI.map((t) => ({ ...t, posts: resto.filter((p) => p.data.tema === t.id) })),
      { id: 'altri', titolo: 'Altri articoli', posts: resto.filter((p) => !noti.includes(p.data.tema)) },
    ].filter((t) => t.posts.length);
  });

  // «Continua a leggere»: gli articoli scelti a mano in `collegati`; se manca,
  // quelli dello stesso tema. Le bozze restano fuori finché non sono pubblicate.
  eleventyConfig.addFilter('collegatiA', (posts, slug, scelti, tema) => {
    const altri = posts.filter((p) => p.fileSlug !== slug);
    const trovati = scelti
      ? scelti.map((s) => altri.find((p) => p.fileSlug === s)).filter(Boolean)
      : altri.filter((p) => p.data.tema === tema);
    return trovati.slice(0, 3);
  });

  eleventyConfig.addFilter('dataItaliana', (value) =>
    new Intl.DateTimeFormat('it-IT', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    }).format(value)
  );

  eleventyConfig.addFilter('dataISO', (value) => value.toISOString().slice(0, 10));

  return {
    dir: {
      input: '_blog',
      output: 'blog',
      includes: '_includes',
    },
    markdownTemplateEngine: 'njk',
    htmlTemplateEngine: 'njk',
  };
};
