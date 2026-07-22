/**
 * MS Balaji Stone Crusher — Google Sheet copy (mirror bridge)
 *
 * OPTIONAL. The app stores its data on GitHub; this small bridge lets the app
 * also keep a live COPY of everything in the Google Sheet it is attached to,
 * for easy viewing and printing. The app sends the full data after each save
 * and this script rewrites the "Sales" and "Expenses" tabs to match.
 *
 * Setup (once): open a Google Sheet → Extensions → Apps Script → paste this
 * file → Deploy → New deployment → Web app → Execute as: Me, Who has access:
 * Anyone → copy the URL into the app's Backup tab ("Google Sheet copy").
 * Keep the URL private.
 */

var SALES_HEADERS = ['ID', 'Date', 'Material', 'Quantity', 'Unit', 'Rate', 'Amount', 'Customer', 'Payment', 'Notes'];
var EXP_HEADERS = ['ID', 'Date', 'Category', 'Amount', 'Paid By', 'Description'];

function doGet() {
  return json_({ ok: true, message: 'MS Balaji sheet bridge is working' });
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (!d || !Array.isArray(d.sales) || !Array.isArray(d.expenses)) {
      throw new Error('Invalid data');
    }
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      writeTab_('Sales', SALES_HEADERS, d.sales.map(function (s) {
        return [s.id, s.date, s.material, s.qty, s.unit, s.rate, s.amount,
          s.customer || '', s.payment || '', s.notes || ''];
      }));
      writeTab_('Expenses', EXP_HEADERS, d.expenses.map(function (x) {
        return [x.id, x.date, x.category, x.amount, x.paidBy || '', x.notes || ''];
      }));
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true, sales: d.sales.length, expenses: d.expenses.length });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function writeTab_(name, headers, rows) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clearContents();
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  sh.setFrozenRows(1);
  if (rows.length) {
    sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}
