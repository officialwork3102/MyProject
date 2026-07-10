const { JWT } = require("google-auth-library");

const SHEET_ID = process.env.GOOGLE_SHEET_ID;
const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

let cachedClient = null;

function getClient() {
  if (cachedClient) return cachedClient;

  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  // Vercel env vars store literal \n as two characters - convert back to real newlines.
  const key = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");

  if (!email || !key || !SHEET_ID) {
    throw new Error(
      "Missing Google Sheets env vars. Need GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, GOOGLE_SHEET_ID."
    );
  }

  cachedClient = new JWT({ email, key, scopes: SCOPES });
  return cachedClient;
}

async function authedFetch(url, options = {}) {
  const client = getClient();
  const token = await client.getAccessToken();

  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token.token}`,
      "Content-Type": "application/json",
    },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Sheets API error ${res.status}: ${body}`);
  }
  return res.json();
}

// Reads all values from a tab (e.g. "Customer_Master" or "Bills").
async function getValues(tabName) {
  const range = encodeURIComponent(`${tabName}`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${range}`;
  try {
    const data = await authedFetch(url);
    return data.values || [];
  } catch (err) {
    // Tab doesn't exist yet - treat as empty rather than crashing the request.
    if (String(err.message).includes("400") || String(err.message).includes("404")) {
      return [];
    }
    throw err;
  }
}

// Appends one or more data rows to a tab. Creates the tab first if it
// doesn't exist yet, writing `setupRows` (header row, plus any totals-formula
// rows) before any data lands - so the formulas are already in place and
// future appends simply land below them.
// async function appendRows(tabName, rows, setupRows) {
//   const exists = await tabExists(tabName);
//   if (!exists) {
//     await addTab(tabName);
//     if (setupRows && setupRows.length > 0) {
//       await appendRowsRaw(tabName, setupRows);
//     }
//   }
//   await appendRowsRaw(tabName, rows);
// }
// with below function it will check headers as well
async function appendRows(tabName, rows, setupRows) {
  const exists = await tabExists(tabName);
  if (!exists) {
    await addTab(tabName);
  }

  if (setupRows && setupRows.length > 0) {
    const currentValues = await getValues(tabName);
    if (currentValues.length === 0) {
      await appendRowsRaw(tabName, setupRows);
    }
  }

  await appendRowsRaw(tabName, rows);
}

// Creates the "Summary" tab (overall totals across every customer) once, if
// it isn't there yet. Pulls from Bills/Receipts totals via cross-tab formulas
// so it always reflects the latest data with no extra writes needed later.
async function ensureSummaryTab() {
  const exists = await tabExists("Summary");
  if (exists) return;

  await addTab("Summary");
  await appendRowsRaw("Summary", [
    ["Metric", "Value"],
    ["Total Billed (all customers)", "=IFERROR(Bills!D2,0)"],
    ["Total Received (all customers)", "=IFERROR(Receipts!C2,0)"],
    ["Outstanding Balance", "=B2-B3"],
  ]);
}

async function appendRowsRaw(tabName, rows) {
  const range = encodeURIComponent(`${tabName}!A1`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${range}:append?valueInputOption=USER_ENTERED`;
  await authedFetch(url, {
    method: "POST",
    body: JSON.stringify({ values: rows }),
  });
}

async function getSpreadsheetMeta() {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}?fields=sheets.properties.title`;
  return authedFetch(url);
}

async function tabExists(tabName) {
  const meta = await getSpreadsheetMeta();
  const titles = (meta.sheets || []).map((s) => s.properties.title);
  return titles.includes(tabName);
}

async function addTab(tabName) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}:batchUpdate`;
  await authedFetch(url, {
    method: "POST",
    body: JSON.stringify({
      requests: [{ addSheet: { properties: { title: tabName } } }],
    }),
  });
}

module.exports = { getValues, appendRows, addTab, tabExists, ensureSummaryTab };
