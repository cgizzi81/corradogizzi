// pulizia-gmail.gs — Google Apps Script, da incollare su script.google.com
// nell'account Gmail che riceve le notifiche di Calendly.
//
// Le notifiche contengono nome, telefono e motivo della visita. Una volta al
// mese sposta nel cestino quelle più vecchie di 12 mesi; Gmail svuota il
// cestino da solo dopo 30 giorni.
//
// Tocca solo i singoli messaggi delle prenotazioni: non le ricevute o gli
// avvisi dell'account Calendly, e non i messaggi più recenti che Gmail ha
// raggruppato nella stessa conversazione.
//
// 1. Esegui `conta`: scrive nel registro i numeri, senza toccare niente.
// 2. Se i numeri tornano, esegui `installa` una volta sola.

const MITTENTE = 'notifications@calendly.com';

function limite_() {
  const d = new Date();
  d.setMonth(d.getMonth() - 12);
  return d;
}

// Prima si raccoglie tutto, poi si cancella: cancellando durante la ricerca
// le pagine successive slitterebbero.
function vecchi_(ricerca) {
  const prima = limite_(), messaggi = [];
  for (let n = 0; ; n += 100) {
    const pagina = GmailApp.search(ricerca + ' older_than:1y', n, 100);
    pagina.forEach(c => c.getMessages().forEach(m => {
      if (m.getDate() < prima && !m.isInTrash()) messaggi.push(m);
    }));
    if (pagina.length < 100) return messaggi;
  }
}

function mittente_(m) {
  const da = m.getFrom().toLowerCase();
  const tra = da.match(/<([^<>]+)>\s*$/);
  return tra ? tra[1] : da.trim();
}

function conta() {
  const per = {};
  vecchi_('from:calendly.com').forEach(m => {
    const da = mittente_(m);
    if (/[@.]calendly\.com$/.test(da)) per[da] = (per[da] || 0) + 1;
  });
  Logger.log('Messaggi di Calendly oltre i 12 mesi: ' + JSON.stringify(per));
  Logger.log('Finirebbero nel cestino: ' + (per[MITTENTE] || 0) + ' (solo ' + MITTENTE + ')');
}

function pulisci() {
  const da = vecchi_('from:' + MITTENTE).filter(m => mittente_(m) === MITTENTE);
  da.forEach(m => m.moveToTrash());
  Logger.log('Spostati nel cestino: ' + da.length);
}

function installa() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('pulisci').timeBased().onMonthDay(1).atHour(5).create();
  Logger.log('Installato: gira il primo del mese, tra le 5 e le 6');
}
