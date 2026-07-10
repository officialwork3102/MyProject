"use client";

import { useRef, useState } from "react";

const EMPTY_BILL = { customerName: "", billNo: "", date: "", total: "", products: [] };
const EMPTY_RECEIPT = { customerName: "", date: "", amountPaid: "", paymentMode: "", reference: "" };

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function Home() {
  const [mode, setMode] = useState("bill");
  const [step, setStep] = useState("capture"); // capture | extracting | reviewing | submitting | done
  const [error, setError] = useState("");

  const [previewUrl, setPreviewUrl] = useState(null);
  const [imageBase64, setImageBase64] = useState(null);
  const [mimeType, setMimeType] = useState("image/jpeg");

  const [form, setForm] = useState(EMPTY_BILL);
  const [customerSuggestion, setCustomerSuggestion] = useState(null); // { canonicalName, score, isNew }
  const [customerDecision, setCustomerDecision] = useState(null); // { canonicalName, isNew }

  const fileInputRef = useRef(null);

  function resetAll() {
    setStep("capture");
    setPreviewUrl(null);
    setImageBase64(null);
    setForm(mode === "bill" ? EMPTY_BILL : EMPTY_RECEIPT);
    setCustomerSuggestion(null);
    setCustomerDecision(null);
    setError("");
  }

  function switchMode(next) {
    setMode(next);
    setStep("capture");
    setPreviewUrl(null);
    setImageBase64(null);
    setForm(next === "bill" ? EMPTY_BILL : EMPTY_RECEIPT);
    setCustomerSuggestion(null);
    setCustomerDecision(null);
    setError("");
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setPreviewUrl(URL.createObjectURL(file));
    setMimeType(file.type || "image/jpeg");
    setStep("extracting");

    try {
      const base64 = await fileToBase64(file);
      setImageBase64(base64);

      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base64Image: base64, mimeType: file.type || "image/jpeg", mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Extraction failed");

      const extracted = data.extracted || {};
      if (mode === "bill") {
        setForm({
          customerName: extracted.customerName || "",
          billNo: extracted.billNo || "",
          date: extracted.date || "",
          total: extracted.total ?? "",
          products: (extracted.products || []).map((p) => ({
            name: p.name || "",
            quantity: p.quantity ?? "",
            rate: p.rate ?? "",
            price: p.price ?? "",
          })),
        });
      } else {
        setForm({
          customerName: extracted.customerName || "",
          date: extracted.date || "",
          amountPaid: extracted.amountPaid ?? "",
          paymentMode: extracted.paymentMode || "",
          reference: extracted.reference || "",
        });
      }

      setCustomerSuggestion(data.customerSuggestion);
      setCustomerDecision(null);
      setStep("reviewing");
    } catch (err) {
      setError(String(err.message || err));
      setStep("capture");
    }
  }

  function updateField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function updateProduct(idx, key, value) {
    setForm((f) => {
      const products = [...f.products];
      products[idx] = { ...products[idx], [key]: value };
      return { ...f, products };
    });
  }

  function addProduct() {
    setForm((f) => ({ ...f, products: [...f.products, { name: "", quantity: "", rate: "", price: "" }] }));
  }

  function removeProduct(idx) {
    setForm((f) => ({ ...f, products: f.products.filter((_, i) => i !== idx) }));
  }

  function confirmMatch() {
    setCustomerDecision({ canonicalName: customerSuggestion.canonicalName, isNew: false });
    updateField("customerName", customerSuggestion.canonicalName);
  }

  function confirmAsNew() {
    setCustomerDecision({ canonicalName: form.customerName.trim(), isNew: true });
  }

  async function handleSubmit() {
    if (!customerDecision) {
      setError("Please confirm the customer before submitting.");
      return;
    }
    setError("");
    setStep("submitting");
    try {
      const payload =
        mode === "bill"
          ? {
              billNo: form.billNo,
              date: form.date,
              total: Number(form.total) || 0,
              products: form.products.map((p) => ({
                name: p.name,
                quantity: Number(p.quantity) || 0,
                rate: Number(p.rate) || 0,
                price: Number(p.price) || 0,
              })),
            }
          : {
              date: form.date,
              amountPaid: Number(form.amountPaid) || 0,
              paymentMode: form.paymentMode,
              reference: form.reference,
            };

      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, data: payload, customerDecision }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Submit failed");

      setStep("done");
    } catch (err) {
      setError(String(err.message || err));
      setStep("reviewing");
    }
  }

  return (
    <main className="app">
      <div className="app-header">
        <h1>Bill Scanner</h1>
      </div>

      <div className="toggle">
        <button className={mode === "bill" ? "active" : ""} onClick={() => switchMode("bill")}>
          Bill
        </button>
        <button className={mode === "receipt" ? "active" : ""} onClick={() => switchMode("receipt")}>
          Payment Receipt
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {step === "capture" && (
        <div className="capture-zone">
          <p>Scan a {mode === "bill" ? "bill" : "payment receipt"} to get started.</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
          <button className="btn btn-primary" onClick={() => fileInputRef.current?.click()}>
            Open Camera
          </button>
        </div>
      )}

      {step === "extracting" && (
        <div className="card">
          {previewUrl && <img className="preview-thumb" src={previewUrl} alt="Captured scan" />}
          <div className="status-banner">Reading the {mode === "bill" ? "bill" : "receipt"}…</div>
        </div>
      )}

      {(step === "reviewing" || step === "submitting") && (
        <>
          <div className="card">
            {previewUrl && <img className="preview-thumb" src={previewUrl} alt="Captured scan" />}

            {customerSuggestion && !customerDecision && (
              <div className="match-banner">
                {customerSuggestion.isNew ? (
                  <>
                    <p>
                      No confident existing customer match for <strong>"{form.customerName}"</strong>.
                    </p>
                    <span className="score">Best guess similarity: {Math.round(customerSuggestion.score * 100)}%</span>
                  </>
                ) : (
                  <p>
                    Did you mean <strong>{customerSuggestion.canonicalName}</strong>?
                  </p>
                )}
                <div className="match-actions">
                  {!customerSuggestion.isNew && (
                    <button onClick={confirmMatch}>Yes, that's them</button>
                  )}
                  <button onClick={confirmAsNew}>
                    {customerSuggestion.isNew ? "Save as new customer" : "No, it's a new customer"}
                  </button>
                </div>
              </div>
            )}

            {customerDecision && (
              <div className="confirmed-pill">
                ✓ {customerDecision.isNew ? "New customer:" : "Matched:"} {customerDecision.canonicalName}
                <button className="btn-ghost" onClick={() => setCustomerDecision(null)} style={{ marginLeft: 4 }}>
                  change
                </button>
              </div>
            )}

            <div className="field">
              <label>Customer name</label>
              <input
                value={form.customerName}
                onChange={(e) => updateField("customerName", e.target.value)}
              />
            </div>

            {mode === "bill" ? (
              <>
                <div className="row2">
                  <div className="field">
                    <label>Bill No</label>
                    <input value={form.billNo} onChange={(e) => updateField("billNo", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Date</label>
                    <input value={form.date} onChange={(e) => updateField("date", e.target.value)} />
                  </div>
                </div>
                <div className="field">
                  <label>Total</label>
                  <input
                    inputMode="decimal"
                    value={form.total}
                    onChange={(e) => updateField("total", e.target.value)}
                  />
                </div>

                <p className="section-label">Products</p>
                {form.products.map((p, idx) => (
                  <div className="product-row" key={idx}>
                    <button className="remove-row" onClick={() => removeProduct(idx)}>
                      remove
                    </button>
                    <div className="field">
                      <label>Item</label>
                      <input value={p.name} onChange={(e) => updateProduct(idx, "name", e.target.value)} />
                    </div>
                    <div className="row2">
                      <div className="field">
                        <label>Qty</label>
                        <input
                          inputMode="decimal"
                          value={p.quantity}
                          onChange={(e) => updateProduct(idx, "quantity", e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label>Rate</label>
                        <input
                          inputMode="decimal"
                          value={p.rate}
                          onChange={(e) => updateProduct(idx, "rate", e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label>Price</label>
                      <input
                        inputMode="decimal"
                        value={p.price}
                        onChange={(e) => updateProduct(idx, "price", e.target.value)}
                      />
                    </div>
                  </div>
                ))}
                <button className="add-row-btn" onClick={addProduct}>
                  + Add item
                </button>
              </>
            ) : (
              <>
                <div className="field">
                  <label>Date</label>
                  <input value={form.date} onChange={(e) => updateField("date", e.target.value)} />
                </div>
                <div className="field">
                  <label>Amount paid</label>
                  <input
                    inputMode="decimal"
                    value={form.amountPaid}
                    onChange={(e) => updateField("amountPaid", e.target.value)}
                  />
                </div>
                <div className="row2">
                  <div className="field">
                    <label>Payment mode</label>
                    <input
                      value={form.paymentMode}
                      onChange={(e) => updateField("paymentMode", e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Reference</label>
                    <input
                      value={form.reference}
                      onChange={(e) => updateField("reference", e.target.value)}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="footer-actions">
            <button className="btn btn-primary" disabled={step === "submitting"} onClick={handleSubmit}>
              {step === "submitting" ? <span className="spinner" /> : null}
              {step === "submitting" ? "Saving…" : "Submit"}
            </button>
            <button className="btn-ghost" onClick={resetAll}>
              Discard and rescan
            </button>
          </div>
        </>
      )}

      {step === "done" && (
        <div className="card">
          <div className="status-banner">Saved to your sheet ✓</div>
          <button className="btn btn-primary" onClick={resetAll}>
            Scan another
          </button>
        </div>
      )}
    </main>
  );
}
