const { getValues, appendRows, ensureSummaryTab } = require("../../../lib/sheets");

// Each *_SETUP array is written once, the moment a tab is first created:
// row 1 is the header, any rows after it are totals formulas. Data rows
// appended later automatically land below whatever's already there, so the
// formulas' open-ended ranges (…3:100000 etc.) keep covering every future row.

const BILLS_HEADER = ["bill_no", "customer", "date", "total", "uploaded_at"];
const BILLS_SETUP = [BILLS_HEADER, ["", "TOTAL", "", "=SUM(D3:D100000)", ""]];

const PRODUCTS_HEADER = ["bill_no", "product", "quantity", "rate", "price"];
const PRODUCTS_SETUP = [PRODUCTS_HEADER, ["", "TOTAL", "", "", "=SUM(E3:E100000)"]];

const RECEIPTS_HEADER = ["customer", "date", "amount_paid", "payment_mode", "reference", "uploaded_at"];
const RECEIPTS_SETUP = [RECEIPTS_HEADER, ["TOTAL", "", "=SUM(C3:C100000)", "", "", ""]];

const MASTER_HEADER = ["canonical_name", "aliases", "first_seen"];
const MASTER_SETUP = [MASTER_HEADER];

const CUSTOMER_TAB_HEADER = ["type", "date", "ref_no", "details", "amount", "uploaded_at"];
// Data starts at row 5, so the SUMIF/reference ranges below (5:100000, and
// the E2/E3 cell refs) stay accurate as rows are appended.
const CUSTOMER_TAB_SETUP = [
  CUSTOMER_TAB_HEADER,
  ["Total Billed", "", "", "", '=SUMIF(A5:A100000,"Bill",E5:E100000)', ""],
  ["Total Received", "", "", "", '=SUMIF(A5:A100000,"Receipt",E5:E100000)', ""],
  ["Balance Due", "", "", "", "=E2-E3", ""],
];

async function ensureCustomerInMaster(canonicalName, isNew) {
  if (!isNew) return;
  const rows = await getValues("Customer_Master");
  const already = rows.slice(1).some((r) => (r[0] || "").trim() === canonicalName.trim());
  if (already) return;

  await appendRows(
    "Customer_Master",
    [[canonicalName, "", new Date().toISOString().slice(0, 10)]],
    MASTER_SETUP
  );
}

async function POST(req) {
  try {
    const { mode, data, customerDecision } = await req.json();
    if (!mode || !data || !customerDecision?.canonicalName) {
      return Response.json({ error: "Missing mode, data, or customerDecision" }, { status: 400 });
    }

    const canonicalName = customerDecision.canonicalName.trim();
    const uploadedAt = new Date().toISOString();

    await ensureCustomerInMaster(canonicalName, customerDecision.isNew);

    if (mode === "bill") {
      const { billNo, date, total, products = [] } = data;

      await appendRows("Bills", [[billNo, canonicalName, date, total, uploadedAt]], BILLS_SETUP);

      if (products.length > 0) {
        const productRows = products.map((p) => [billNo, p.name, p.quantity, p.rate, p.price]);
        await appendRows("Bill_Products", productRows, PRODUCTS_SETUP);
      }

      const productSummary = products.map((p) => `${p.name} x${p.quantity}`).join(", ");
      await appendRows(
        canonicalName,
        [["Bill", date, billNo, productSummary, total, uploadedAt]],
        CUSTOMER_TAB_SETUP
      );
    } else if (mode === "receipt") {
      const { date, amountPaid, paymentMode, reference } = data;

      await appendRows(
        "Receipts",
        [[canonicalName, date, amountPaid, paymentMode || "", reference || "", uploadedAt]],
        RECEIPTS_SETUP
      );

      await appendRows(
        canonicalName,
        [["Receipt", date, reference || "", "", amountPaid, uploadedAt]],
        CUSTOMER_TAB_SETUP
      );
    } else {
      return Response.json({ error: "mode must be 'bill' or 'receipt'" }, { status: 400 });
    }

    await ensureSummaryTab();

    return Response.json({ ok: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}

module.exports = { POST };
