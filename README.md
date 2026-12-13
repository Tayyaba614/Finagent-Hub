# FinAgent Hub
**Intelligent Financial Audit, Anomaly & What-If Forecasting System**

FinAgent Hub is a multi-agent financial auditing and forecasting web application built with **FastAPI**, **SQLite**, and a 7-view **HTML/CSS/JS** dashboard.
# Project Team
Tania Ramzan (Team Leader) — Roll No: BSM-23-12

Tayyaba Iftikhar — Roll No: BSM-23-23

Mantasha — Roll No: BSM-23-25
## Key Features
- **7-View Audit Console:** Overview & Audit, Transactions & Reconciliation, Flags & Audit Trail, Recurring & Vendors, Report & AI Q&A, Agent Team, and Project Team.
- **Multi-Agent Orchestration:** Coordinated workflow across Supervisor, Extraction, Validation, Analysis, Anomaly, and Reporting agents.
- **Cross-File Reconciliation:** Matches entries across uploaded statements/ledgers and highlights unmatched discrepancies.
- **What-If Cash Forecast & Runway Simulator:** Interactive expense rate and extra monthly inflow controls to test net cash flow and runway impact.
- **Audit Review & Export:** Reviewer status updates with audit trail logging, plus `.MD` and print-ready PDF report export.

## Local Setup
```bash
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn backend.main:app --reload
