<div align="center">

# EXPORT — API 3 Buyer Discovery & Email Marketing Dashboard

**An end-to-end B2B export buyer discovery, validation, AI classification, and outreach tracking dashboard.**

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](index.html)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](styles.css)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?style=for-the-badge&logo=javascript&logoColor=14284B)](app.js)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-129E8B?style=for-the-badge)](#quick-start)
[![License: MIT](https://img.shields.io/badge/License-MIT-D9911A?style=for-the-badge)](LICENSE)

<br />

<img src="assets/dashboard-preview.png" alt="EXPORT Buyer Discovery & Email Marketing Dashboard Preview" width="100%" />

</div>

---

## Overview

**EXPORT** is a self-contained, zero-dependency web dashboard inspired by the international buyer discovery & export email marketing workflow (Singing Bowls, Brass Lamps & Home Decor export pipeline). It brings together **automated API-style lead processing** and **10 manual export buyer-finding techniques** inside one clean, responsive interface.

> Runs directly in any modern browser with zero build step or backend required. All changes persist automatically in `localStorage` and can be imported/exported anytime as `buyers.csv` and `sent_log.csv`.

---

## End-to-End Pipeline Architecture

```mermaid
flowchart LR
    A["1. Discover<br/>(10 Channels & Queries)"] --> B["2. Extract<br/>(buyers.csv & Text Parser)"]
    B --> C["3. Validate<br/>(Syntax, Typos & Roles)"]
    C --> D["4. Classify<br/>(Gemini AI / Heuristics)"]
    D --> E["5–6. Campaign & PDF<br/>(Gmail Composer & Brochure)"]
    E --> F["7–8. Dedupe & Track<br/>(sent_log.csv Audit Guard)"]
```

---

## Modules & Features

| Module | What It Does |
| :--- | :--- |
| **Overview & Reporting** | Clickable 6-step pipeline flow bar, 3 hero KPI cards, secondary metrics, interactive SVG trend chart (`14D` / `30D` / `All` + hover tooltips), qualification funnel, lead source & country breakdowns, quick actions, and live activity feed |
| **1. Buyer Discovery** | Dynamic query builder for **LinkedIn People Boolean**, **Google Maps Showrooms**, **Google Search**, and **ImportYeti** with Copy & Open links, simulated `+3 Leads` discovery batch loader, and an interactive **10-method Manual Export Playbook** checklist |
| **2. Buyers & Extractor** | Drag-and-drop `buyers.csv` uploader, **Quick Text Data Extractor** (parses emails, phones, URLs, and `City, ST`), manual add/edit modal, search/sort/multi-filter table, bulk delete, template download, and `buyers.csv` export |
| **3. Email Validation** | Syntax & formatting validator flagging missing `@`, consecutive dots, whitespace, typo domains (e.g. `gmial.com`), role-based inboxes (`info@`, `purchasing@`, `support@`), and duplicates — with **one-click typo fixes** |
| **4. Gemini AI Classification** | Segments leads into **Business Buyer (B2B)**, **Individual Buyer**, or **Needs Review** with confidence scores and explanations. Works offline via built-in B2B heuristics or live with your own **Gemini API key** (stored only in browser `localStorage`). Includes one-click manual overrides |
| **5–6. Campaign & PDF** | Merge-token outreach composer (`{{contact_name}}`, `{{company_name}}`, `{{country}}`, etc.), live email preview, custom PDF upload with lightweight size warnings, **built-in printable Product Presentation PDF brochure**, safety filters, pre-flight recipient queue, **Simulate Campaign Send** (`sent_log.csv`), **Open Mail Draft** (`mailto:`), and **Export Eligible CSV** |
| **7–8. Dedupe & Sent Log** | Live email/domain duplicate checker across `buyers.csv` & `sent_log.csv`, duplicate group viewer with one-click exact-email cleanup, searchable `sent_log.csv` audit trail, **Mark Replied** toggle, and CSV import/export |
| **9. Settings & Storage** | Company & sender profile, daily Gmail send limit, PDF size warning threshold, unsubscribe footer, Gemini AI model & key configuration, JSON workspace backup, Reset Demo Data, and Clear All Buyers |

---

## Quick Start

### Option 1: Open Directly (Fastest)
1. Clone or download this repository.
2. Double-click **`index.html`** to open it in Chrome, Edge, or Firefox.

### Option 2: Run Local Preview Server (Windows PowerShell)
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8090
```
Then open [http://localhost:8090/](http://localhost:8090/) in your browser.

---

## Project Structure

```text
export-buyer-dashboard/
├── index.html                  # Dashboard shell & all 9 module views
├── styles.css                  # Deep navy / teal / blue / amber design system + print styles
├── app.js                      # Full client-side logic (CSV I/O, charts, validation, AI, dedupe)
├── data.js                     # Embedded demo dataset mirroring CSV files for offline file:// use
├── serve.ps1                   # Zero-dependency PowerShell static HTTP preview server
├── assets/
│   └── dashboard-preview.png   # Sample widescreen dashboard screenshot
├── data/
│   ├── buyers.csv              # 24 fictional demo buyer records (.example domains)
│   └── sent_log.csv            # 10 fictional outreach audit records
├── LICENSE                     # MIT License
├── .gitignore
└── README.md
```

---

## Flat-File CSV Schemas

- **`data/buyers.csv`** — `id, contact_name, company_name, email, phone, website, country, city_state, source, buyer_type, validation_status, validation_note, classification, confidence, classification_reason, unsubscribed, notes, created_at`
- **`data/sent_log.csv`** — `log_id, sent_at, contact_name, company_name, email, domain, country, subject, pdf_attached, status, mode, notes`

---

## Important Notes & Safety

- **Demo Data Only:** All pre-seeded contacts use reserved fictional `.example` domains so no real third-party addresses are ever emailed during testing.
- **Email Validation Caveat:** Syntax validation filters malformed addresses and typos, but does **not** verify live inbox existence — combine with MX/SMTP verification before large production sends.
- **Gmail Sending Mode:** Because this is a pure front-end dashboard without an OAuth mail backend, **Simulate Campaign Send** logs safely into `sent_log.csv` to validate deduplication and reporting. Use **Open Mail Draft** or **Export Eligible CSV** for real mail-merge workflows.
- **Reference:** Conceptual workflow inspired by *Knowledge World* — [API Export & Manual Export Tricks to Get Buyers in Different Countries](https://www.youtube.com/watch?v=_ixy46sPpmY).

---

## Author

**Harshit Singh** — [@harshitsinghcs27-debug](https://github.com/harshitsinghcs27-debug)

## License

This project is licensed under the [MIT License](LICENSE).
