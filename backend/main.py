import json
import os
import sqlite3
from pathlib import Path
from typing import List
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from agents.reporting_agent import run_reporting_agent
from agents.supervisor import run_supervisor_workflow
from database import DB_NAME, init_db
from reconciliation import reconcile_transactions
from services.document_reader import read_document

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
FRONTEND_DIR = BASE_DIR / "frontend"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _load_env_file() -> None:
    try:
        from dotenv import load_dotenv

        for env_path in (BASE_DIR / ".env", BACKEND_DIR / ".env"):
            if env_path.exists():
                load_dotenv(env_path, override=False)
    except ImportError:
        pass


_load_env_file()

app = FastAPI(title="FinAgent Hub")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    _load_env_file()
    init_db()


def _get_db_connection() -> sqlite3.Connection:
    db_path = Path(DB_NAME)
    if not db_path.is_absolute():
        db_path = BACKEND_DIR / db_path
    return sqlite3.connect(db_path)


class AskRequest(BaseModel):
    question: str


class ReviewRequest(BaseModel):
    status: str


def build_raw_documents(saved_paths: List[Path]) -> list[dict]:
    raw_documents = []
    for path in saved_paths:
        text = read_document(str(path))
        raw_documents.append({
            "filename": path.name,
            "text": text or "",
        })
    return raw_documents


def _extract_transactions_list(extracted_docs: list[dict]) -> list[dict]:
    transactions: list[dict] = []
    for doc in extracted_docs or []:
        filename = doc.get("filename") or "document"
        doc_txs = doc.get("transactions") or []
        if isinstance(doc_txs, list):
            for tx in doc_txs:
                if not isinstance(tx, dict):
                    continue
                raw_amt = tx.get("amount", tx.get("value", 0))
                try:
                    amt_val = float(str(raw_amt).replace(",", "").strip())
                except Exception:
                    amt_val = 0.0

                tx_type = (
                    tx.get("type")
                    or tx.get("category")
                    or ("Income" if amt_val > 0 and str(tx.get("direction", "")).lower() in ("credit", "cr", "income") else "Expense" if amt_val < 0 else "Entry")
                )

                source_name = tx.get("source") or tx.get("file") or filename

                transactions.append({
                    "date": tx.get("date") or "-",
                    "file": source_name,
                    "source": source_name,
                    "description": tx.get("description") or tx.get("narration") or tx.get("title") or "Transaction",
                    "type": tx_type,
                    "amount": abs(amt_val),
                })
    return transactions


def _fallback_report(metrics: dict, flags: list[dict], note: str) -> str:
    flag_lines = (
        "\n".join(
            f"- [{f.get('issue_type', 'Flag')}] {f.get('description', '')} ({f.get('evidence', '')})"
            for f in flags
        )
        if flags
        else "- No items flagged for human review."
    )
    return (
        f"1. Executive Summary\n{note}\n\n"
        f"2. Financial Metrics Overview\n"
        f"- Documents Analyzed: {metrics.get('documents_analyzed', 0)}\n"
        f"- Transactions: {metrics.get('transaction_count', 0)}\n"
        f"- Total Income: {metrics.get('total_income', 0)}\n"
        f"- Total Expense: {metrics.get('total_expense', 0)}\n"
        f"- Net Cash Flow: {metrics.get('net_cash_flow', 0)}\n\n"
        f"3. Flagged Items for Human Review\n{flag_lines}\n\n"
        f"4. Recommended Next Steps\n- Review any flagged transactions with supporting records."
    )


def save_analysis_to_db(extracted_docs: list[dict], raw_flags: list[dict], metrics: dict, report_text: str) -> list[dict]:
    init_db()
    conn = _get_db_connection()
    cursor = conn.cursor()
    saved_flags: list[dict] = []

    try:
        cursor.execute("PRAGMA table_info(documents)")
        existing_cols = {row[1] for row in cursor.fetchall()}
        if "doc_type" not in existing_cols:
            cursor.execute("ALTER TABLE documents ADD COLUMN doc_type TEXT")

        for doc in extracted_docs:
            raw_text = doc.get("raw_text") or json.dumps(doc.get("transactions", []))
            cursor.execute(
                "INSERT INTO documents (filename, doc_type, raw_text) VALUES (?, ?, ?)",
                (doc.get("filename"), doc.get("doc_type", "document"), raw_text),
            )

        for item in raw_flags:
            status = item.get("status") or "Pending Review"
            cursor.execute(
                "INSERT INTO anomalies (issue_type, description, evidence, status) VALUES (?, ?, ?, ?)",
                (item.get("issue_type", "Flag"), item.get("description", ""), item.get("evidence", ""), status),
            )
            saved_flags.append({
                "id": cursor.lastrowid,
                "issue_type": item.get("issue_type", "Flag"),
                "description": item.get("description", ""),
                "evidence": item.get("evidence", ""),
                "status": status,
            })

        cursor.execute(
            "INSERT INTO reports (summary, metrics_json) VALUES (?, ?)",
            (report_text, json.dumps(metrics)),
        )
        conn.commit()
    finally:
        conn.close()

    return saved_flags


def _set_anomaly_status(anomaly_id: int, status: str) -> dict:
    new_status = (status or "").strip()
    if not new_status:
        raise HTTPException(status_code=400, detail="Review status cannot be empty.")

    init_db()
    conn = _get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "UPDATE anomalies SET status = ? WHERE id = ?",
            (new_status, anomaly_id),
        )
        conn.commit()
        updated = cursor.rowcount
    finally:
        conn.close()

    if updated == 0:
        raise HTTPException(status_code=404, detail=f"Anomaly {anomaly_id} not found.")

    return {"id": anomaly_id, "status": new_status}


@app.get("/api/latest")
async def get_latest_analysis():
    init_db()
    conn = _get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT summary, metrics_json FROM reports ORDER BY id DESC LIMIT 1")
        report_row = cursor.fetchone()
        cursor.execute("SELECT id, issue_type, description, evidence, status FROM anomalies ORDER BY id DESC")
        flag_rows = cursor.fetchall()
    finally:
        conn.close()

    metrics = {}
    report = ""
    if report_row:
        report = report_row[0] or ""
        try:
            metrics = json.loads(report_row[1] or "{}")
        except Exception:
            metrics = {}

    saved_flags = [
        {
            "id": r[0],
            "issue_type": r[1],
            "description": r[2],
            "evidence": r[3],
            "status": r[4],
        }
        for r in flag_rows
    ]

    return {
        "metrics": metrics,
        "flags": saved_flags,
        "saved_flags": saved_flags,
        "transactions": [],
        "reconciliation_summary": None,
        "report": report,
    }


@app.get("/api/anomalies")
async def list_anomalies():
    init_db()
    conn = _get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id, issue_type, description, evidence, status FROM anomalies ORDER BY id DESC")
        rows = cursor.fetchall()
    finally:
        conn.close()

    items = [
        {
            "id": r[0],
            "issue_type": r[1],
            "description": r[2],
            "evidence": r[3],
            "status": r[4],
        }
        for r in rows
    ]
    return {"anomalies": items, "flags": items}


@app.post("/api/analyze")
async def analyze_documents(files: List[UploadFile] = File(...)):
    try:
        saved_paths: List[Path] = []
        saved_names: List[str] = []

        for file in files:
            safe_name = Path(file.filename or "upload.bin").name
            target = UPLOAD_DIR / safe_name
            content = await file.read()
            target.write_bytes(content)
            saved_paths.append(target)
            saved_names.append(safe_name)

        raw_documents = build_raw_documents(saved_paths)
        workflow_result = run_supervisor_workflow(raw_documents)

        extracted_docs = workflow_result.get("extracted_data", [])
        metrics = dict(workflow_result.get("metrics", {}))
        raw_flags = workflow_result.get("flags", [])
        report_text = workflow_result.get("report", "")

        raw_transactions = _extract_transactions_list(extracted_docs)
        recon_output = reconcile_transactions(raw_transactions)
        transactions = recon_output["transactions"]
        reconciliation_summary = recon_output["summary"]

        if "transaction_count" not in metrics and transactions:
            metrics["transaction_count"] = len(transactions)

        if not report_text or "GEMINI_API_KEY is not set" in report_text:
            if os.getenv("GEMINI_API_KEY"):
                try:
                    report_text = run_reporting_agent(metrics, raw_flags, extracted_docs)
                except Exception as exc:
                    report_text = _fallback_report(metrics, raw_flags, f"Gemini report error: {exc}")
            else:
                report_text = _fallback_report(metrics, raw_flags, "GEMINI_API_KEY not set; showing summary report.")

        saved_flags = save_analysis_to_db(extracted_docs, raw_flags, metrics, report_text)

        agent_logs = list(workflow_result.get("agent_logs", []))
        agent_logs.insert(0, {
            "agent": "Supervisor",
            "detail": (
                f"Processed {len(saved_names)} file(s): {', '.join(saved_names)} "
                f"(Reconciled: {reconciliation_summary['matched_count']} matched, "
                f"{reconciliation_summary['unmatched_count']} unmatched)"
            ),
            "status": "Completed",
        })

        return {
            "metrics": metrics,
            "flags": saved_flags,
            "saved_flags": saved_flags,
            "transactions": transactions,
            "reconciliation_summary": reconciliation_summary,
            "agent_logs": agent_logs,
            "report": report_text,
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}") from exc


@app.post("/api/flags/{anomaly_id}/status")
async def update_flag_status(anomaly_id: int, payload: ReviewRequest):
    return _set_anomaly_status(anomaly_id, payload.status)


@app.post("/api/review/{anomaly_id}")
async def update_review(anomaly_id: int, payload: ReviewRequest):
    return _set_anomaly_status(anomaly_id, payload.status)


@app.post("/api/ask")
async def ask_question(payload: AskRequest):
    init_db()
    conn = _get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT summary, metrics_json FROM reports ORDER BY id DESC LIMIT 1")
        row = cursor.fetchone()
        cursor.execute("SELECT id, issue_type, description, evidence, status FROM anomalies ORDER BY id DESC LIMIT 20")
        flag_rows = cursor.fetchall()
    finally:
        conn.close()

    if not row:
        return {"answer": "No report found in database yet. Please run multi-agent analysis first."}

    summary, metrics_json = row
    flags_summary = [
        {"id": r[0], "issue_type": r[1], "description": r[2], "status": r[4]}
        for r in flag_rows
    ]

    if os.getenv("GEMINI_API_KEY"):
        try:
            from google import genai

            client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
            prompt = (
                "Answer the user's question based only on this report, metrics, and flagged items.\n"
                f"Question: {payload.question}\n"
                f"Metrics: {metrics_json}\n"
                f"Flags: {json.dumps(flags_summary)}\n"
                f"Report: {summary}"
            )
            res = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
            )
            if res.text:
                return {"answer": res.text}
        except Exception:
            pass

    return {"answer": f"Latest Metrics: {metrics_json}\n\n{summary[:800]}"}


if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")