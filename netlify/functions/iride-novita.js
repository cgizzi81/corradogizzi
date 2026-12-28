// iride-novita.js — le «Novità» dell'app Iride, scritte da emr-clinic (28/12/2026).
//
// Sta allo stesso indirizzo che l'app legge da sempre, /app/guide/novita.json:
//   GET  l'ultimo elenco mandato da emr-clinic; finché non ce n'è uno, il file
//        app/guide/novita.json del sito.
//   PUT  emr-clinic (server/avvisiPazienti.js) manda l'elenco intero, con la
//        chiave IRIDE_AVVISI_CHIAVE. Niente deploy: conta dal minuto dopo.
//
// ⚠️ Testi pubblici, mai dati di pazienti.
// ⚠️ L'archivio dei Blobs è UNO per tutto il sito: senza il nome diverso, una
// prova dall'anteprima di un ramo finirebbe sui telefoni dei pazienti.
import { createHash, timingSafeEqual } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import iniziale from '../../app/guide/novita.json' with { type: 'json' }

const MASSIMO = 200_000
const GIORNO = /^\d{4}-\d{2}-\d{2}$/
const LINK = /^https:\/\/corradogizzi\.it\/[A-Za-z0-9/_.#-]*$/
const CAMPI = new Set(['id', 'cat', 'data', 'scade', 'titolo', 'testo', 'link'])

const impronta = (s) => createHash('sha256').update(s).digest()
const testo = (s, max) => typeof s === 'string' && s.length > 0 && s.length <= max

/** Le regole di Iride (www/js/novita.js): lì una voce storta si scarta in silenzio, qui si rifiuta tutto. */
export function valido(d) {
  if (d?.v !== 1 || Number.isNaN(Date.parse(d.aggiornato)) || !Array.isArray(d.novita) || d.novita.length > 200) return false
  const id = new Set(d.novita.map((n) => n?.id))
  return id.size === d.novita.length && d.novita.every((n) => (
    Object.keys(n).every((k) => CAMPI.has(k))
    && /^[a-z0-9-]{1,60}$/.test(n.id) && ['ambulatorio', 'glaucoma', 'app'].includes(n.cat)
    && testo(n.titolo, 120) && testo(n.testo, 800) && GIORNO.test(n.data)
    && (n.scade === undefined || GIORNO.test(n.scade)) && (n.link === undefined || LINK.test(n.link))
  ))
}

const json = (corpo, status = 200, altre = {}) => Response.json(corpo, {
  status, headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', ...altre },
})

export default async (req, context) => {
  const nome = context?.deploy?.context === 'production' ? 'elenco' : 'elenco-prova'
  const archivio = () => getStore({ name: 'iride-novita', consistency: 'strong' })

  if (req.method === 'GET' || req.method === 'HEAD') {
    try { return json((await archivio().get(nome, { type: 'json' })) ?? iniziale) } catch (err) {
      // Non il file del sito: è più vecchio, e un telefono nuovo vedrebbe avvisi già ritirati.
      console.error('iride-novita:', err.message)
      return json({ errore: 'archivio-non-disponibile' }, 503)
    }
  }
  if (req.method !== 'PUT') return json({ errore: 'metodo-non-ammesso' }, 405, { Allow: 'GET, HEAD, PUT' })

  const chiave = process.env.IRIDE_AVVISI_CHIAVE?.trim()
  if (!chiave) return json({ errore: 'chiave-mancante' }, 503)
  const data = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''
  if (!timingSafeEqual(impronta(data), impronta(chiave))) return json({ errore: 'chiave-errata' }, 401)

  const corpo = await req.text()
  if (corpo.length > MASSIMO) return json({ errore: 'troppo-lungo' }, 413)
  let elenco
  try { elenco = JSON.parse(corpo) } catch { return json({ errore: 'illeggibile' }, 400) }
  if (!valido(elenco)) return json({ errore: 'elenco-non-valido' }, 400)
  try { await archivio().setJSON(nome, elenco) } catch (err) {
    console.error('iride-novita:', err.message)
    return json({ errore: 'archivio-non-disponibile' }, 503)
  }
  return json({ ok: true, quante: elenco.novita.length })
}

export const config = { path: '/app/guide/novita.json' }
