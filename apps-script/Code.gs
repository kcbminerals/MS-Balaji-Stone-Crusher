/**
 * MS Balaji Stone Crusher — Sales & Expenditure App
 * Partners: Mahesh K & Sayed
 *
 * Data is stored in the Google Sheet this script is attached to:
 *   - "Sales" sheet     : one row per sale
 *   - "Expenses" sheet  : one row per expenditure
 *
 * Extra backups:
 *   - makeBackup() copies the whole spreadsheet into a Drive folder
 *     ("MS Balaji Stone Crusher Backups"), keeping the latest 30 copies.
 *   - installDailyBackup() sets a trigger so a backup is taken
 *     automatically every night around 9 PM.
 *   - The app also offers manual JSON / CSV downloads.
 */

var SALES_SHEET = 'Sales';
var EXP_SHEET = 'Expenses';
var SALES_HEADERS = ['ID', 'Date', 'Material', 'Quantity', 'Unit', 'Rate', 'Amount', 'Customer', 'Payment', 'Notes'];
var EXP_HEADERS = ['ID', 'Date', 'Category', 'Amount', 'Paid By', 'Description'];
var BACKUP_FOLDER = 'MS Balaji Stone Crusher Backups';
var BACKUPS_TO_KEEP = 30;

function doGet(e) {
  // JSON API mode — used by the GitHub Pages app (index.html in the repo root)
  if (e && e.parameter && e.parameter.action) {
    return handle_(e.parameter.action, null);
  }
  // Page mode — the built-in Apps Script app
  ensureSetup_();
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('MS Balaji Stone Crusher')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function doPost(e) {
  var action, data;
  try {
    var body = JSON.parse(e.postData.contents);
    action = body.action;
    data = body.data || {};
  } catch (err) {
    return json_({ ok: false, error: 'Bad request' });
  }
  return handle_(action, data);
}

function handle_(action, data) {
  try {
    ensureSetup_();
    switch (action) {
      case 'ping':
        return json_({ ok: true, message: 'MS Balaji Stone Crusher connector is working' });
      case 'get':
        var d = getData();
        return json_({ ok: true, sales: d.sales, expenses: d.expenses, sheetUrl: d.sheetUrl });
      case 'backup':
        return json_({ ok: true, message: makeBackup() });
      case 'enableAutoBackup':
        return json_({ ok: true, message: installDailyBackup() });
      case 'addSale':
        return json_({ ok: true, record: addSale(data) });
      case 'addExpense':
        return json_({ ok: true, record: addExpense(data) });
      case 'delete':
        return json_({ ok: true, removed: deleteEntry(data.kind, data.id) });
      case 'restore':
        return json_({ ok: true, counts: restoreAll(data) });
      case 'clear':
        clearAllData();
        return json_({ ok: true });
      default:
        return json_({ ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- setup ---------------- */

function ss_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function ensureSetup_() {
  var ss = ss_();
  ensureSheet_(ss, SALES_SHEET, SALES_HEADERS);
  ensureSheet_(ss, EXP_SHEET, EXP_HEADERS);
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ---------------- read ---------------- */

function getData() {
  ensureSetup_();
  var ss = ss_();
  var sales = readRows_(ss.getSheetByName(SALES_SHEET)).map(function (r) {
    return {
      id: String(r[0]), date: fmtDate_(r[1]), material: String(r[2] || ''),
      qty: Number(r[3]) || 0, unit: String(r[4] || ''), rate: Number(r[5]) || 0,
      amount: Number(r[6]) || 0, customer: String(r[7] || ''),
      payment: String(r[8] || ''), notes: String(r[9] || '')
    };
  });
  var expenses = readRows_(ss.getSheetByName(EXP_SHEET)).map(function (r) {
    return {
      id: String(r[0]), date: fmtDate_(r[1]), category: String(r[2] || ''),
      amount: Number(r[3]) || 0, paidBy: String(r[4] || ''), notes: String(r[5] || '')
    };
  });
  return { sales: sales, expenses: expenses, sheetUrl: ss.getUrl() };
}

function readRows_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues()
    .filter(function (r) { return String(r[0]) !== ''; });
}

function fmtDate_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(v);
}

/* ---------------- write ---------------- */

function uid_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

function idExists_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2) return false;
  return sh.getRange(2, 1, last - 1, 1).getValues()
    .some(function (r) { return String(r[0]) === String(id); });
}

function addSale(s) {
  ensureSetup_();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = ss_().getSheetByName(SALES_SHEET);
    if (s.id && idExists_(sh, s.id)) return s; // retried upload — already saved
    s.id = s.id || uid_();
    sh.appendRow([
      s.id, s.date, s.material, s.qty, s.unit, s.rate, s.amount,
      s.customer, s.payment, s.notes
    ]);
  } finally {
    lock.releaseLock();
  }
  return s;
}

function addExpense(e) {
  ensureSetup_();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = ss_().getSheetByName(EXP_SHEET);
    if (e.id && idExists_(sh, e.id)) return e; // retried upload — already saved
    e.id = e.id || uid_();
    sh.appendRow([e.id, e.date, e.category, e.amount, e.paidBy, e.notes]);
  } finally {
    lock.releaseLock();
  }
  return e;
}

function deleteEntry(kind, id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = ss_().getSheetByName(kind === 'sale' ? SALES_SHEET : EXP_SHEET);
    var ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
    for (var i = ids.length - 1; i >= 1; i--) {
      if (String(ids[i][0]) === String(id)) {
        sh.deleteRow(i + 1);
        return true;
      }
    }
    return false;
  } finally {
    lock.releaseLock();
  }
}

function restoreAll(data) {
  if (!data || !Array.isArray(data.sales) || !Array.isArray(data.expenses)) {
    throw new Error('Invalid backup data');
  }
  ensureSetup_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    makeBackup(); // safety copy of current data before overwriting
    var ss = ss_();
    writeAll_(ss.getSheetByName(SALES_SHEET), SALES_HEADERS, data.sales.map(function (s) {
      return [s.id || uid_(), s.date, s.material, s.qty, s.unit, s.rate, s.amount,
        s.customer || '', s.payment || '', s.notes || ''];
    }));
    writeAll_(ss.getSheetByName(EXP_SHEET), EXP_HEADERS, data.expenses.map(function (e) {
      return [e.id || uid_(), e.date, e.category, e.amount, e.paidBy || '', e.notes || ''];
    }));
  } finally {
    lock.releaseLock();
  }
  return { sales: data.sales.length, expenses: data.expenses.length };
}

function clearAllData() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    makeBackup(); // safety copy before wiping
    var ss = ss_();
    clearDataRows_(ss.getSheetByName(SALES_SHEET));
    clearDataRows_(ss.getSheetByName(EXP_SHEET));
  } finally {
    lock.releaseLock();
  }
  return true;
}

function writeAll_(sh, headers, rows) {
  clearDataRows_(sh);
  if (rows.length) {
    sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function clearDataRows_(sh) {
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, sh.getLastColumn()).clearContent();
}

/* ---------------- backups ---------------- */

function makeBackup() {
  var ss = ss_();
  var folder = backupFolder_();
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH.mm');
  DriveApp.getFileById(ss.getId()).makeCopy(ss.getName() + ' — Backup ' + stamp, folder);
  pruneBackups_(folder);
  return 'Backup created: ' + stamp;
}

function backupFolder_() {
  var it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
}

function pruneBackups_(folder) {
  var files = [];
  var it = folder.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(BACKUPS_TO_KEEP).forEach(function (f) { f.setTrashed(true); });
}

function installDailyBackup() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'makeBackup';
  });
  if (exists) return 'Daily auto-backup is already ON';
  ScriptApp.newTrigger('makeBackup').timeBased().everyDays(1).atHour(21).create();
  return 'Daily auto-backup is now ON (runs every night around 9 PM)';
}
