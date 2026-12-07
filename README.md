# Kirana Voice — Bilingual (Telugu & English) Smart Shop Management System

**Kirana Voice** is a full-stack, voice-powered business management web application built for Indian kirana shop owners. Shopkeepers can manage daily sales, billing, inventory stock, customer udhar (credit & repayments), shop expenses, and profit reports using **Telugu**, **English**, or **mixed Telugu-English** voice commands as well as full manual controls.

---

## Key Features

- **Bilingual Voice Assistant (Telugu + English)**
  - Capture speech via the browser's Web Speech API (`te-IN` / `en-IN`) or type commands directly.
  - 14-step confirmation workflow: recognizes speech, detects language, extracts structured details, asks follow-up questions when details (e.g. quantity or price) are missing, and **never saves without user confirmation**.
  - Optional backend AI interpretation (`Gemini` or `OpenAI`-compatible) with strict backend JSON validation and automatic local rule-based fallback when no API key is configured.
- **6 Core Business Modules**
  1. **Dashboard Overview**: Live sales today, total stock units, pending customer udhar, today's expenses, recent transactions, low stock alerts, and payment-mode split directly from SQLite.
  2. **Sales & Billing**: Search products, build Cash / UPI / Udhar bills, enforce available stock limits (prevent overselling), automatically deduct stock, and print/view invoices.
  3. **Stock Management**: Add, edit, and delete products with purchase/selling prices, categories, low-stock alerts, manual stock adjustments, and stock movement history.
  4. **Customers & Udhar**: Add/edit customers, record credit (`udhar`) and repayments (`Cash`, `UPI`, `Bank`), view individual customer transaction ledgers, and manage payments.
  5. **Expenses**: Track daily shop expenses across 6 categories (`Electricity`, `Transport`, `Rent`, `Supplier payments`, `Maintenance`, `Others`), with edit & delete support.
  6. **Reports**: Daily, Weekly, and Monthly sales, expenses, net profit calculations, stock summary, customer outstanding balances, and CSV export.
- **Security & Data Isolation**
  - Password hashing with Node.js built-in `crypto.scrypt` + timing-safe verification.
  - SHA-256 hashed Bearer session tokens stored in SQLite.
  - Strict shop-level data isolation (`shop_id` scoped on every query and mutation).
  - Atomic multi-table database transactions (`withTransaction`) for billing, stock updates, and udhar repayments.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite, Lucide Icons
- **Backend**: Node.js, Express.js, TypeScript (`tsx`)
- **Database**: SQLite using Node.js built-in **`node:sqlite`** (`DatabaseSync`) — zero native C++ addons (`better-sqlite3` is not used)
- **Optional AI**: Configurable backend integration (`AI_PROVIDER=gemini` or `openai`)

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js 22.13+** or **Node.js 24+** (includes built-in `node:sqlite`)
- **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Optional: Configure Environment Variables
The app starts and works **without** any API key using its built-in local voice parser.
To enable optional AI voice command parsing:
```bash
cp .env.example .env
```
Edit `.env` and set your backend key (`AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` or `GEMINI_API_KEY`). **Never commit `.env` to GitHub.**

### 3. Run in Production Mode (Single Server on Port 3000)
```bash
npm run build
npm start
```
Open **http://localhost:3000** in your browser.

### Or Run in Development Mode (Hot Reload)
Run the backend API server and Vite frontend dev server in two terminals:
```bash
# Terminal 1: Backend API on port 3000
npm run server

# Terminal 2: Frontend dev server (proxies /api -> http://127.0.0.1:3000)
npx vite --port=5173
```

---

## Run with Docker

Make sure Docker Desktop / Docker Engine is installed, then run:
```bash
docker compose up --build
```
- Exposes **http://localhost:3000** (`3000:3000`).
- Persists your SQLite database inside `./data/kirana-voice.db`.
- Starts cleanly even if `.env` is not present.

---

## Example Voice Commands

### Telugu
- `ఈరోజు 5 కిలోల బియ్యం అమ్మాను 300 రూపాయలు.` → Records a Cash sale of 5 kg Rice for ₹300 and deducts stock
- `రమేష్ 500 రూపాయలు అప్పు తీసుకున్నాడు.` → Records ₹500 customer udhar (credit) for Ramesh
- `రమేష్ 200 రూపాయలు కట్టాడు.` → Records ₹200 repayment from Ramesh
- `ఈరోజు కరెంట్ బిల్ 1000 రూపాయలు.` → Records ₹1,000 Electricity expense
- `10 కిలోల కందిపప్పు స్టాక్ లో చేర్చు.` → Adds +10 kg Toor Dal to stock

### English
- `Add 20 packets of biscuits to stock.` → Adds +20 pkt Biscuits to inventory
- `What are today's total sales?` → Displays today's sales summary
- `Show low stock products.` → Lists low-stock items
- `Generate this month's report.` → Generates the monthly sales/expenses/profit report
- `I sold rice` → Prompts follow-up for missing quantity and price before saving

---

## Running Automated Tests

```bash
npm run lint
npm run build
npm test
npx tsx scripts/test-auth.mjs
npx tsx scripts/test-api.mjs
npx tsx scripts/test-voice.mjs
npx tsx scripts/test-ai.mjs
```
