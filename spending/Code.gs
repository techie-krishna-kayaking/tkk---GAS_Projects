// ============================================================
// KriSu Family Expense Tracker — Code.gs
// Google Apps Script Backend (V8 Runtime)
// ============================================================
//
// ⚠️  KEY ARCHITECTURE NOTE:
//     This app uses google.script.run (NOT fetch/doPost) for all
//     client↔server communication. This is the correct GAS pattern
//     and avoids the JSON parse errors caused by redirect responses.
// ============================================================

// ──────────────────────────────────────────────────────────────
// CONFIGURATION — Update these before deploying
// ──────────────────────────────────────────────────────────────
const CONFIG = {
  SPREADSHEET_ID: '1CvyvHbjekvnslOMsfjJj3efXcCTC-1jm8d5DotD684k',
  SHEET_NAME:     'KriSu_Spending',
  CACHE_TTL:      300,   // Cache TTL in seconds (5 min)
  RECENT_COUNT:   15,    // Rows shown in Recent Entries table
};

// ──────────────────────────────────────────────────────────────
// ALL VALID CATEGORIES — must stay in sync with the HTML form
// ──────────────────────────────────────────────────────────────
const ALL_CATEGORIES = [
  'Grocery', 'Veg+Flowers', 'Dairy', 'Cloth', 'Med', 'Hospital',
  'Restaurant', 'Commute', 'Books', 'Trip', 'Electronics', 'Utilities',
  'Subscriptions', 'Personal Care', 'Kids', 'Gifts', 'Household',
  'Sports', 'Entertainment', 'Other',
];

// ALL VALID PAYMENT METHODS — must stay in sync with the HTML form
const ALL_PAID_VIAS = [
  'Credit Card', 'UPI', 'Cash', 'Bank Transfer', 'Debit Card', 'EMI',
];

// ──────────────────────────────────────────────────────────────
// ENTRY POINT: doGet — serves the HTML web app
// ──────────────────────────────────────────────────────────────
function doGet(e) {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('KriSu Family Expense 💚')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

// ──────────────────────────────────────────────────────────────
// FUNCTION: saveExpense
// Called from frontend via: google.script.run.saveExpense(payload)
// ──────────────────────────────────────────────────────────────
function saveExpense(payload) {
  try {
    if (!payload || !payload.category || !payload.paidVia || !payload.price) {
      return { success: false, error: 'Missing required fields.' };
    }

    const price = parseFloat(payload.price);
    if (isNaN(price) || price <= 0) {
      return { success: false, error: 'Price must be a positive number.' };
    }

    const ss    = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sheet) return { success: false, error: `Sheet "${CONFIG.SHEET_NAME}" not found.` };

    const now     = new Date();
    const dateStr = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

    let ipAddress = 'N/A';
    try {
      const ipRes = UrlFetchApp.fetch('https://api.ipify.org?format=json', {
        muteHttpExceptions: true, deadline: 3,
      });
      if (ipRes.getResponseCode() === 200) {
        ipAddress = JSON.parse(ipRes.getContentText()).ip;
      }
    } catch (_) { ipAddress = 'Unavailable'; }

    const sanitize = (s) => String(s || '').replace(/[\r\n<>]/g, '').trim().substring(0, 500);

    // Column order: DATE, CATEGORY, PAID_VIA, COMMENT, PRICE, USER_AGENT, PLATFORM, SCREEN_SIZE, IP_ADDRESS
    sheet.appendRow([
      dateStr,
      sanitize(payload.category),
      sanitize(payload.paidVia),
      sanitize(payload.comment),
      price,
      sanitize(payload.userAgent),
      sanitize(payload.platform),
      sanitize(payload.screenSize),
      ipAddress,
    ]);

    invalidateCache();
    return { success: true, message: 'Expense saved! 💚' };

  } catch (err) {
    Logger.log('saveExpense error: ' + err);
    return { success: false, error: err.toString() };
  }
}

// ──────────────────────────────────────────────────────────────
// FUNCTION: getRecentEntries
// Returns the last 15 rows newest-first for the entries table.
// ──────────────────────────────────────────────────────────────
function getRecentEntries() {
  try {
    const allData = getAllSheetData();

    const recent = allData
      .slice(-CONFIG.RECENT_COUNT)
      .reverse()
      .map(row => ({
        date:     formatDisplayDate(row[0]),
        category: String(row[1] || ''),
        paidVia:  String(row[2] || ''),
        comment:  String(row[3] || ''),
        price:    parseFloat(row[4]) || 0,
      }));

    return { success: true, data: recent };
  } catch (err) {
    Logger.log('getRecentEntries error: ' + err);
    return { success: false, error: err.toString() };
  }
}

// ──────────────────────────────────────────────────────────────
// FUNCTION: getMonthlyData
// Returns category + paidVia totals for current & previous month.
// ──────────────────────────────────────────────────────────────
function getMonthlyData() {
  try {
    const cacheKey = 'monthly_v3';
    const cached   = getCached(cacheKey);
    if (cached) return cached;

    const allData       = getAllSheetData();
    const now           = new Date();
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const result = {
      currentMonth: aggregateByPeriod(allData, now.getFullYear(), now.getMonth()),
      lastMonth:    aggregateByPeriod(allData, lastMonthDate.getFullYear(), lastMonthDate.getMonth()),
    };

    const response = { success: true, data: result };
    setCached(cacheKey, response);
    return response;

  } catch (err) {
    Logger.log('getMonthlyData error: ' + err);
    return { success: false, error: err.toString() };
  }
}

// ──────────────────────────────────────────────────────────────
// FUNCTION: getYearlyData
// Returns month-on-month breakdown for the current calendar year.
//
// FIX: CATEGORIES now includes ALL 20 categories matching the
// HTML form, so no expenses are silently dropped from the chart.
// Previously only 6 categories were listed here, causing the
// Category chart to show much lower totals than the Payment chart.
// ──────────────────────────────────────────────────────────────
function getYearlyData() {
  try {
    const cacheKey = 'yearly_v3';
    const cached   = getCached(cacheKey);
    if (cached) return cached;

    const allData     = getAllSheetData();
    const currentYear = new Date().getFullYear();

    const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

    // ✅ ALL 20 categories — was previously only 6, causing missing data
    const CATEGORIES = ALL_CATEGORIES;
    const PAID_VIAS  = ALL_PAID_VIAS;

    const categoryByMonth = {};
    const paidViaByMonth  = {};
    MONTHS.forEach(m => {
      categoryByMonth[m] = {};
      paidViaByMonth[m]  = {};
      CATEGORIES.forEach(c => { categoryByMonth[m][c] = 0; });
      PAID_VIAS.forEach(p  => { paidViaByMonth[m][p]  = 0; });
    });

    allData.forEach(row => {
      const d = parseDate(row[0]);
      if (!d || d.getFullYear() !== currentYear) return;

      const m     = MONTHS[d.getMonth()];
      const cat   = String(row[1] || '');
      const pay   = String(row[2] || '');
      const price = parseFloat(row[4]) || 0;

      if (cat && categoryByMonth[m] !== undefined) {
        // If category is not in the predefined list, bucket it as 'Other'
        const catKey = CATEGORIES.includes(cat) ? cat : 'Other';
        categoryByMonth[m][catKey] = (categoryByMonth[m][catKey] || 0) + price;
      }

      if (pay && paidViaByMonth[m] !== undefined) {
        // If payment method is not in the predefined list, bucket it as 'Other'
        const payKey = PAID_VIAS.includes(pay) ? pay : 'Other';
        // Note: 'Other' is not in PAID_VIAS by default; add it dynamically
        paidViaByMonth[m][payKey] = (paidViaByMonth[m][payKey] || 0) + price;
      }
    });

    const response = {
      success: true,
      data: { months: MONTHS, categories: CATEGORIES, paidVias: PAID_VIAS, categoryByMonth, paidViaByMonth },
    };
    setCached(cacheKey, response);
    return response;

  } catch (err) {
    Logger.log('getYearlyData error: ' + err);
    return { success: false, error: err.toString() };
  }
}

// ──────────────────────────────────────────────────────────────
// HELPERS
// ──────────────────────────────────────────────────────────────

function getAllSheetData() {
  const ss    = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) throw new Error(`Sheet "${CONFIG.SHEET_NAME}" not found.`);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, 9).getValues();
}

function aggregateByPeriod(allData, year, month) {
  const byCategory = {};
  const byPaidVia  = {};
  let   total      = 0;
  allData.forEach(row => {
    const d = parseDate(row[0]);
    if (!d || d.getFullYear() !== year || d.getMonth() !== month) return;
    const cat   = String(row[1] || 'Other');
    const pay   = String(row[2] || 'Other');
    const price = parseFloat(row[4]) || 0;
    byCategory[cat] = (byCategory[cat] || 0) + price;
    byPaidVia[pay]  = (byPaidVia[pay]  || 0) + price;
    total += price;
  });
  return { byCategory, byPaidVia, total };
}

function parseDate(val) {
  if (!val) return null;
  if (val instanceof Date) return val;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

function formatDisplayDate(val) {
  const d = parseDate(val);
  if (!d) return String(val || '');
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'dd MMM HH:mm');
}

function getCached(key) {
  try {
    const raw = CacheService.getScriptCache().get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

function setCached(key, value) {
  try {
    const json = JSON.stringify(value);
    if (json.length < 90000) CacheService.getScriptCache().put(key, json, CONFIG.CACHE_TTL);
  } catch (_) {}
}

function invalidateCache() {
  try { CacheService.getScriptCache().removeAll(['monthly_v3','yearly_v3']); } catch (_) {}
}

// ──────────────────────────────────────────────────────────────
// SETUP: Run once from Apps Script editor → Run → setupSheet
// ──────────────────────────────────────────────────────────────
function setupSheet() {
  const ss    = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  let   sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) { sheet = ss.insertSheet(CONFIG.SHEET_NAME); }

  const headers = ['DATE','CATEGORY','PAID_VIA','COMMENT','PRICE','USER_AGENT','PLATFORM','SCREEN_SIZE','IP_ADDRESS'];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    const hr = sheet.getRange(1, 1, 1, headers.length);
    hr.setBackground('#1a7a4a');
    hr.setFontColor('#ffffff');
    hr.setFontWeight('bold');
    hr.setFontSize(11);
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
    Logger.log('✅ Sheet headers created.');
  } else {
    Logger.log('ℹ️  Sheet already has data — skipped.');
  }
}