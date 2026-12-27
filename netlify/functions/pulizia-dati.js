// pulizia-dati.js — cancella i dati dei moduli più vecchi di 12 mesi, il limite
// dichiarato nella privacy policy. Gira il primo del mese (netlify.toml).
//
// Cosa cancella:
//   1. gli invii dei moduli conservati da Netlify, spam compreso;
//   2. nella casella info@, le sole e-mail AUTOMATICHE nate dai moduli: le
//      notifiche di Netlify, le copie dei preventivi e le notifiche delle
//      prenotazioni di Calendly (non le sue ricevute). Le e-mail scritte da
//      persone non si toccano: il resoconto dice quante sono, si guardano a mano.
//
// Dentro Calendly non può arrivare: la cancellazione via API è riservata al
// piano Enterprise. Il resoconto ricorda i passi da fare a mano.
//
// Senza PULIZIA_ATTIVA=1 conta e basta. A ogni giro arriva comunque un'e-mail
// di resoconto, con soli numeri: se un mese non arriva, qualcosa si è rotto.
//
// Variabili d'ambiente:
//   NETLIFY_API_TOKEN  token personale Netlify (vale per tutto l'account)
//   PULIZIA_ATTIVA     "1" per cancellare davvero
//   IMAP_HOST          facoltativa, default imaps.aruba.it
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  già presenti per i preventivi
//   SITE_ID            la mette Netlify

const nodemailer = require('nodemailer');

const MESI = 12;
const API = 'https://api.netlify.com/api/v1';
const MITTENTE_NETLIFY = 'formresponses@netlify.com';
const MITTENTE_CALENDLY = 'notifications@calendly.com';
const OGGETTO_PREVENTIVO = 'Preventivo indicativo — Dott. Corrado Gizzi';

function limite(oggi = new Date()) {
  const d = new Date(oggi);
  d.setUTCMonth(d.getUTCMonth() - MESI);
  return d;
}

// Le funzioni programmate hanno 30 secondi: ci si ferma prima, il resto va al
// giro dopo e il resoconto lo dice.
const scaduto = fine => Date.now() > fine;

async function pulisciModuli({ token, sito, prima, attiva, fine, chiama = fetch }) {
  const intestazioni = { Authorization: `Bearer ${token}` };
  const vecchi = [];
  let totale = 0;
  for (const stato of ['', '&state=spam']) {
    for (let pagina = 1; ; pagina += 1) {
      const r = await chiama(`${API}/sites/${sito}/submissions?per_page=100&page=${pagina}${stato}`, { headers: intestazioni });
      if (!r.ok) throw new Error(`Netlify risponde ${r.status} all'elenco dei moduli`);
      const invii = await r.json();
      totale += invii.length;
      vecchi.push(...invii.filter(i => new Date(i.created_at) < prima).map(i => i.id));
      if (invii.length < 100) break;
      if (scaduto(fine)) throw new Error('tempo finito durante l\'elenco dei moduli');
    }
  }
  let cancellati = 0;
  if (attiva) {
    for (const id of vecchi) {
      if (scaduto(fine)) break;
      const r = await chiama(`${API}/submissions/${id}`, { method: 'DELETE', headers: intestazioni });
      if (!r.ok && r.status !== 404) throw new Error(`Netlify risponde ${r.status} alla cancellazione, dopo ${cancellati} invii`);
      cancellati += 1;
    }
  }
  return { totale, vecchi: vecchi.length, cancellati };
}

// Il server cerca «contiene»: il confronto esatto si rifà qui, perché da una
// ricerca troppo larga si cancellerebbe posta vera.
function automatica(busta, casella) {
  const da = (busta?.from?.[0]?.address || '').toLowerCase();
  if (da === MITTENTE_NETLIFY || da === MITTENTE_CALENDLY) return true;
  return da === casella.toLowerCase() && busta?.subject === OGGETTO_PREVENTIVO;
}

async function pulisciPosta({ client, casella, prima, attiva, fine }) {
  const esito = { automatiche: 0, vecchie: 0, cancellate: 0, daGuardare: 0 };
  await client.connect();
  try {
    for (const { path, specialUse } of await client.list()) {
      if (specialUse !== '\\Sent' && path.toUpperCase() !== 'INBOX') continue;
      const blocco = await client.getMailboxLock(path);
      try {
        const daCancellare = [];
        for await (const m of client.fetch('1:*', { uid: true, envelope: true, internalDate: true })) {
          const vecchia = new Date(m.internalDate) < prima;
          if (automatica(m.envelope, casella)) {
            esito.automatiche += 1;
            if (vecchia) daCancellare.push(m.uid);
          } else if (vecchia) esito.daGuardare += 1;
          if (scaduto(fine)) throw new Error(`tempo finito leggendo ${path}`);
        }
        esito.vecchie += daCancellare.length;
        if (attiva && daCancellare.length) {
          if (!await client.messageDelete(daCancellare, { uid: true })) throw new Error(`cancellazione rifiutata in ${path}`);
          esito.cancellate += daCancellare.length;
        }
      } finally { blocco.release(); }
    }
  } finally { await client.logout().catch(() => {}); }
  return esito;
}

function resoconto({ attiva, prima, moduli, posta }) {
  const righe = [
    attiva ? 'Pulizia attiva: i dati scaduti sono stati cancellati.'
           : 'PROVA: non è stato cancellato niente. Per attivare: PULIZIA_ATTIVA=1 su Netlify.',
    `Limite: tutto ciò che è precedente al ${prima.toISOString().slice(0, 10)}.`,
    '',
    moduli.errore ? `Moduli Netlify: ERRORE, ${moduli.errore}`
      : `Moduli Netlify: ${moduli.totale} conservati, ${moduli.vecchi} oltre il limite, ${moduli.cancellati} cancellati.`,
    posta.errore ? `Casella info@: ERRORE, ${posta.errore}`
      : `Casella info@: ${posta.automatiche} e-mail automatiche (moduli e Calendly), ${posta.vecchie} oltre il limite, ${posta.cancellate} cancellate.`,
  ];
  if (posta.daGuardare) righe.push(`Altre e-mail oltre il limite, da guardare a mano: ${posta.daGuardare}.`);
  righe.push('', 'Da fare a mano su Calendly, in tutti e due gli account (Bologna e Faenza):',
    'Settings > Security > Data > Delete information within a period of time,',
    `dalla data più vecchia fino al ${new Date(prima.getTime() - 864e5).toISOString().slice(0, 10)}, poi Apply, Delete, Yes.`);
  return righe.join('\n');
}

const prova = async f => { try { return await f(); } catch (e) { return { errore: e.message }; } };

exports.handler = async () => {
  const env = process.env;
  const attiva = env.PULIZIA_ATTIVA === '1';
  const prima = limite();
  const inizio = Date.now();

  const moduli = await prova(() => {
    if (!env.NETLIFY_API_TOKEN) throw new Error('manca NETLIFY_API_TOKEN');
    return pulisciModuli({ token: env.NETLIFY_API_TOKEN, sito: env.SITE_ID, prima, attiva, fine: inizio + 10000 });
  });

  const posta = await prova(() => {
    if (!env.SMTP_USER || !env.SMTP_PASS) throw new Error('mancano le credenziali della casella');
    const { ImapFlow } = require('imapflow');
    const client = new ImapFlow({
      host: env.IMAP_HOST || 'imaps.aruba.it', port: 993, secure: true, logger: false,
      connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
    client.on('error', () => {});   // l'errore arriva comunque dalla promessa
    return pulisciPosta({ client, casella: env.SMTP_USER, prima, attiva, fine: inizio + 22000 });
  });

  const testo = resoconto({ attiva, prima, moduli, posta });
  console.log('[pulizia]', testo.replace(/\n+/g, ' | '));

  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    const porta = Number(env.SMTP_PORT) || 465;
    await nodemailer.createTransport({
      host: env.SMTP_HOST, port: porta, secure: porta === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    }).sendMail({
      from: env.SMTP_USER, to: env.SMTP_USER, text: testo,
      subject: `Pulizia dati del sito${moduli.errore || posta.errore ? ': ERRORE' : ''}`,
    }).catch(e => console.error('[pulizia] resoconto non inviato:', e.message));
  }
  return { statusCode: 200, body: 'ok' };
};

Object.assign(exports, { limite, pulisciModuli, pulisciPosta, resoconto, automatica });
