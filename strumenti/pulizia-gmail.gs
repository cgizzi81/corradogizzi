// pulizia-gmail.gs — Google Apps Script, da incollare su script.google.com
// nell'account Gmail che riceve le notifiche di Calendly.
//
// Le notifiche contengono nome, telefono e motivo della visita. Una volta al
// mese sposta nel cestino quelle più vecchie di 12 mesi; Gmail svuota il
// cestino da solo dopo 30 giorni. Cerca solo i mittenti di Calendly.
//
// 1. Esegui `conta`: scrive nel registro quante sono, senza toccarle.
// 2. Se il numero torna, esegui `installa` una volta sola.

const RICERCA = 'from:(calendly.com) older_than:1y';

function conta() {
  let n = 0, pagina;
  do { pagina = GmailApp.search(RICERCA, n, 100); n += pagina.length; } while (pagina.length === 100);
  Logger.log(n + ' conversazioni di Calendly oltre i 12 mesi');
}

function pulisci() {
  for (let giro = 0; giro < 20; giro++) {
    const vecchie = GmailApp.search(RICERCA, 0, 100);
    if (!vecchie.length) return;
    GmailApp.moveThreadsToTrash(vecchie);
  }
}

function installa() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('pulisci').timeBased().onMonthDay(1).atHour(5).create();
}
