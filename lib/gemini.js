const MODEL = "gemini-2.5-flash-lite";

const BILL_SCHEMA = {
  type: "object",
  properties: {
    customerName: { type: "string" },
    billNo: { type: "string" },
    date: { type: "string", description: "As printed on the bill, DD-MM-YYYY if possible" },
    total: { type: "number" },
    products: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          quantity: { type: "number" },
          rate: { type: "number" },
          price: { type: "number" },
        },
        required: ["name"],
      },
    },
  },
  required: ["customerName", "billNo", "date"],
};

const RECEIPT_SCHEMA = {
  type: "object",
  properties: {
    customerName: { type: "string" },
    date: { type: "string", description: "As printed on the receipt, DD-MM-YYYY if possible" },
    amountPaid: { type: "number" },
    paymentMode: { type: "string", description: "cash, UPI, cheque, etc if mentioned, else empty string" },
    reference: { type: "string", description: "receipt no / transaction ref if present, else empty string" },
  },
  required: ["customerName", "date", "amountPaid"],
};

function promptFor(mode) {
  if (mode === "bill") {
    return `This is a photo of a handwritten or printed BILL/INVOICE. Extract the customer name, bill number, date, the total amount, and every product line item (name, quantity, rate, price). If a field is unreadable, use an empty string or 0 rather than guessing. Return only the fields in the schema.`;
  }
  return `This is a photo of a handwritten or printed PAYMENT RECEIPT. Extract the customer name, date, amount paid, payment mode if shown, and any reference/receipt number. If a field is unreadable, use an empty string or 0 rather than guessing. Return only the fields in the schema.`;
}

async function extractFromImage({ base64Image, mimeType, mode }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY env var.");

  const schema = mode === "bill" ? BILL_SCHEMA : RECEIPT_SCHEMA;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;

  const body = {
    contents: [
      {
        parts: [
          { text: promptFor(mode) },
          { inline_data: { mime_type: mimeType, data: base64Image } },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: schema,
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned no extractable content.");

  return JSON.parse(text);
}

module.exports = { extractFromImage };
