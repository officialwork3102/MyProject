# Bill Scanner

Scan handwritten/printed bills and payment receipts, verify the extracted
data on your phone, and save it into a Google Sheet — one tab per data type,
plus one tab per customer.

## What you need to set up (once)

Three things only you can provide: a Gemini API key, a Google Sheet, and a
Google service account that's allowed to write to it.

### 1. Gemini API key (free)
1. Go to https://aistudio.google.com/apikey
2. Sign in with any Google account, click **Create API key**.
3. Copy the key — you'll paste it into Vercel later as `GEMINI_API_KEY`.

### 2. Create the Google Sheet
1. Go to https://sheets.new — this creates a new blank spreadsheet.
2. Name it anything, e.g. "Bill Scanner Data".
3. Copy the Sheet ID from the URL:
   `https://docs.google.com/spreadsheets/d/`**`THIS_LONG_ID`**`/edit`
4. You don't need to create any tabs by hand — the app creates
   `Bills`, `Bill_Products`, `Receipts`, `Customer_Master`, and each
   customer's tab automatically the first time they're needed.

### 3. Google service account (lets the app write to your Sheet)
1. Go to https://console.cloud.google.com/ and create a new project (any name).
2. In the search bar, go to **APIs & Services → Library**, search
   **Google Sheets API**, click **Enable**.
3. Go to **APIs & Services → Credentials → Create Credentials → Service account**.
   Give it any name, click through the defaults, click **Done**.
4. Click the new service account → **Keys** tab → **Add Key → Create new key → JSON**.
   This downloads a `.json` file — keep it, you'll need two values from it.
5. Open that JSON file. You need:
   - `client_email` → this is `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` → this is `GOOGLE_PRIVATE_KEY` (long block starting with `-----BEGIN PRIVATE KEY-----`)
6. **Share your Google Sheet** with that `client_email` address, exactly like
   sharing with a person, giving it **Editor** access. This step is easy to
   miss and is the #1 cause of "permission denied" errors.

### 4. Customer_Master tab (optional but recommended)
Open the sheet, add a tab called `Customer_Master` with header row:
`canonical_name | aliases | first_seen`. Add your known customers now, and
put any known alternate spellings in the `aliases` column, comma-separated
(e.g. `VISHAL, VISHAL SHAMLI`). You can also just let the app create this
tab automatically and add aliases later — either works.

## Deploying (free, ~5 minutes)

1. Create a free account at https://vercel.com (sign in with GitHub is easiest).
2. Push this project folder to a new GitHub repository.
3. In Vercel: **Add New → Project**, import that repo.
4. Before deploying, open **Environment Variables** and add the four values
   from `.env.example`:
   - `GEMINI_API_KEY`
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `GOOGLE_PRIVATE_KEY` (paste the whole key including the BEGIN/END lines)
   - `GOOGLE_SHEET_ID`
5. Click **Deploy**. You'll get a permanent URL like `bill-scanner.vercel.app`.

## Using it on your phone

1. Open your Vercel URL in your phone's browser.
2. iPhone (Safari): tap Share → **Add to Home Screen**.
   Android (Chrome): tap the ⋮ menu → **Add to Home screen** / **Install app**.
3. Open it from the home screen icon from now on — camera access, the toggle,
   and the verify screen all work the same as a normal app.

## How data lands in the Sheet

- **Bills** tab — one row per bill: bill_no, customer, date, total, uploaded_at.
  Row 2 shows a live **TOTAL** of all bills.
- **Bill_Products** tab — one row per product line, linked by bill_no.
  Row 2 shows a live **TOTAL** of all line-item prices.
- **Receipts** tab — one row per payment, fully separate from Bills.
  Row 2 shows a live **TOTAL** of all amounts received.
- **Customer_Master** tab — canonical_name, aliases, first_seen.
- **One tab per customer** — every bill/receipt for that customer, with a
  `type` column (`Bill` / `Receipt`). Rows 2–4 show that customer's live
  **Total Billed**, **Total Received**, and **Balance Due**.
- **Summary** tab — created automatically after your first submission.
  Shows the overall Total Billed and Total Received across every customer,
  and the outstanding balance, pulled live from the Bills/Receipts totals.

All of these are Sheets formulas (`SUM`/`SUMIF`), not values the app writes —
they update instantly as you scan more bills/receipts, and stay correct even
if you edit a row by hand.

To get the Excel file with all tabs: open the Sheet → **File → Download →
Microsoft Excel (.xlsx)**. All tabs come across exactly as they are.

## Local development (optional)
```
npm install
cp .env.example .env.local   # fill in the four values
npm run dev
```
Open http://localhost:3000 — camera capture needs HTTPS or localhost, both
of which this satisfies.
