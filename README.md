# CaseBridge — AI Immigration Case Workflow System (Synthetic Demo)

CaseBridge is a legal workflow platform for solo and small-firm (1–10 staff) immigration attorneys, DOJ-accredited representatives, paralegals, and multilingual clients (English, Bangla, Spanish, Simplified Chinese).

> **Disclaimer:** All people, cases, documents, A-Numbers (`A-SYNTH-*`), receipt numbers (`SYN-*`), and firms in this repository are **100% synthetic**. CaseBridge assists licensed practitioners; it never gives legal advice to the public and never decides eligibility.

## Key Capabilities
- **Deterministic Deadline Engine (`src/domain/deadlines.js`):** 14 editable regulatory rule records (`R1`–`R14`), 8 CFR 1.2 weekend/US federal holiday rolling, 8 CFR 103.8(b) +3-day mail rule, and firm-configurable internal safe dates.
- **Guarded 7-Agent AI Harness (`src/ai/harness.js`, `src/ai/agents.js`):** Agents A–F + Agent G Reviewer with Zod schema validation, prompt-injection isolation, outcome/privacy guardrails, and automatic deterministic **Rules mode** fallback when `GEMINI_API_KEY` is not set.
- **Human-in-the-Loop Approvals (`/admin/approvals`):** Mandatory attorney approval before opening cases, overriding deadlines, marking forms ready, or sending client updates, logged in a SHA-256 hash-chained `audit_log`.
- **Live Quality & Route Self-Tests (`/audit`):** 26 automated tests (deadlines, fairness swap pairs, back-translation, prompt injection, guardrails, tenant isolation) + live browser route self-test.

## Quick Start
```bash
npm install
npm test
npm start
```
Open `http://localhost:3000`. See [DEPLOY.md](./DEPLOY.md) for Render deployment instructions.
