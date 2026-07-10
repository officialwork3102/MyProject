const { extractFromImage } = require("../../../lib/gemini");
const { getValues } = require("../../../lib/sheets");
const { findBestMatch } = require("../../../lib/matching");

const MATCH_THRESHOLD = 0.8; // 80%+ of the OCR'd name's words found in a master record

async function loadCustomerMaster() {
  const rows = await getValues("Customer_Master");
  // rows[0] is the header: canonical_name | aliases | first_seen
  return rows.slice(1).map((row) => ({
    canonicalName: row[0] || "",
    aliases: (row[1] || "").split(",").map((a) => a.trim()).filter(Boolean),
  }));
}

async function POST(req) {
  try {
    const { base64Image, mimeType, mode } = await req.json();

    if (!base64Image || !mode) {
      return Response.json({ error: "Missing base64Image or mode" }, { status: 400 });
    }

    const extracted = await extractFromImage({ base64Image, mimeType, mode });

    let customerSuggestion = { canonicalName: extracted.customerName, score: 0, isNew: true };

    if (extracted.customerName) {
      const master = await loadCustomerMaster();
      const best = findBestMatch(extracted.customerName, master);
      if (best && best.score >= MATCH_THRESHOLD) {
        customerSuggestion = { canonicalName: best.canonicalName, score: best.score, isNew: false };
      } else {
        customerSuggestion = { canonicalName: extracted.customerName, score: best ? best.score : 0, isNew: true };
      }
    }

    return Response.json({ extracted, customerSuggestion });
  } catch (err) {
    console.error(err);
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}

module.exports = { POST };
