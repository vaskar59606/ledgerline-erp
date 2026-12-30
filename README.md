# Ledgerline ERP v2

An offline-first, keyboard-driven **Indian Accounting, GST & ERP** alternative to TallyPrime targeting **Web (PWA), Windows (`.exe` / `.msi`), Linux (`.AppImage` / `.deb`), and Android (`.apk`)** from a single codebase.

## Stack
- **React 19 + TypeScript + Vite 6 + vite-plugin-pwa** (installable offline web app)
- **Tauri v2** (native Windows `.exe`/`.msi`, Linux `.AppImage`/`.deb`, and Android `.apk`)
- **IndexedDB via Dexie.js** behind a pluggable [`StorageAdapter`](src/db/storageAdapter.ts) (ready for Tauri SQLite `Data/` folders)
- **QRCode** (live scannable UPI QR on A4 & 80mm Thermal POS receipts)
- **Vitest** accounting & compliance unit test suite

## Key Modules
- **Multi-Company & FY Rollover** — Unlimited companies; one-click Financial Year rollover carrying Balance Sheet & Stock balances forward.
- **Double-Entry Voucher Engine** — `Sales (F8)`, `Purchase (F9)`, `Receipt (F6)`, `Payment (F5)`, `Contra (F4)`, `Journal (F7)`, `Credit Note (Ctrl+F8)`, `Debit Note (Ctrl+F9)`, plus `Payroll` with searchable comboboxes, live Dr/Cr preview, `Agst Ref` bill settlement, Place of Supply auto-GST, RCM, and TDS.
- **Financial Statements** — Trial Balance, Trading & P&L, Balance Sheet, Ratio Analysis & Direct Cash Flow.
- **GST & Compliance** — Split Input/Output CGST/SGST/IGST, GSTR-3B offset, HSN Summary, **GSTR-1 JSON export**, **GSTR-2B Reconciliation (JSON/CSV)**, **Tally XML Export *and* Import**, TDS Register, and immutable Audit Trail.
- **Bill-wise Ageing** — Receivables & Payables ageing (`Current`, `1–30`, `31–60`, `61–90`, `90+`) with one-click settlement.
- **Inventory, Godowns, Batches & Orders** — Weighted-average Stock Summary, godown filtering, optional Batch No. & Expiry Date, low-stock alerts, service (`SAC 99xx`) awareness, PO/Quotation/Delivery Note conversion.
- **Banking (BRS)** — Inline clearing dates, Cheque/UTR tracking, and Bank Statement CSV auto-match.
- **Payroll** — Attendance/LOP/OT, Employee + Employer PF (12%, ₹15k cap), ESI, PT, safe Bank Salary CSV, and **printable Payslips**.
- **Printing** — A4 GST Tax Invoice **and 80mm Thermal POS Receipt** mode, both with scannable **UPI QR code**.
- **Appearance** — `System` / `Light` / `Dark` theme and `Standard` / `Dense (Tally Classic)` mode inside **Settings → Appearance**.
- **Keyboard Productivity** — `Ctrl+K`/`Alt+G` Go To palette, `Alt+F2` period picker, `Ctrl+N` inline calculator bar.

## Building for Each Platform

### Web / PWA
```bash
npm install
npm test        # Run accounting & importer unit tests
npm run dev     # Start local dev server
npm run build   # Build offline-ready PWA in dist/
```

### Windows `.exe`, Linux `.AppImage`/`.deb`, and Android `.apk`
1. Push a version tag (`git tag v2.0.0 && git push --tags`) or open the **Actions** tab on GitHub and click **Run workflow** on **Build & Release (Windows EXE, Linux, Android APK)**.
2. GitHub Actions automatically builds native installers and attaches them as downloadable artifacts:
   - **Windows:** `Ledgerline ERP_2.0.0_x64-setup.exe` (NSIS) & `.msi`
   - **Linux:** `.AppImage` & `.deb`
   - **Android:** `.apk`

Or build locally with Rust + `@tauri-apps/cli`:
```bash
npx @tauri-apps/cli@2 build                 # Desktop (current OS)
npx @tauri-apps/cli@2 android init && npx @tauri-apps/cli@2 android build --apk
```
