from .analysis_agent import run_analysis_agent
from .anomaly_agent import run_anomaly_agent
from .extraction_agent import run_extraction_agent
from .reporting_agent import run_reporting_agent
from .validation_agent import run_validation_agent


def run_supervisor_workflow(raw_documents: list[dict]) -> dict:
    agent_logs: list[dict] = []
    extracted_docs: list[dict] = []

    for doc in raw_documents:
        filename = doc.get("filename", "unknown_file")
        text = doc.get("text", "")
        extracted = run_extraction_agent(text)
        extracted["filename"] = filename
        extracted_docs.append(extracted)

    agent_logs.append({
        "agent": "Extraction Agent",
        "status": "Completed",
        "detail": f"Extracted structured data from {len(extracted_docs)} document(s)."
    })

    validation_flags = run_validation_agent(extracted_docs)
    agent_logs.append({
        "agent": "Validation Agent",
        "status": "Completed",
        "detail": f"Completed cross-document and field checks ({len(validation_flags)} flag(s))."
    })

    metrics = run_analysis_agent(extracted_docs)
    agent_logs.append({
        "agent": "Analysis Agent",
        "status": "Completed",
        "detail": (
            f"Income: {metrics['total_income']}, Expense: {metrics['total_expense']}, "
            f"Net Cash Flow: {metrics['net_cash_flow']}."
        )
    })

    anomaly_flags = run_anomaly_agent(extracted_docs)
    agent_logs.append({
        "agent": "Anomaly Agent",
        "status": "Completed",
        "detail": f"Checked duplicates and outliers ({len(anomaly_flags)} flag(s))."
    })

    all_flags = validation_flags + anomaly_flags
    report = run_reporting_agent(metrics, all_flags, extracted_docs)
    agent_logs.append({
        "agent": "Reporting Agent",
        "status": "Completed",
        "detail": "Generated final review report with evidence."
    })

    return {
        "agent_logs": agent_logs,
        "extracted_data": extracted_docs,
        "metrics": metrics,
        "flags": all_flags,
        "report": report,
    }