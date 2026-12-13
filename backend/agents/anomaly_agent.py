def run_anomaly_agent(extracted_docs: list[dict], high_value_threshold: float = 100000.0) -> list[dict]:
    anomalies: list[dict] = []
    seen_entries: set[tuple[str, str, float, str]] = set()

    for doc in extracted_docs:
        filename = doc.get("filename", "Document")
        for tx in doc.get("transactions", []):
            date = str(tx.get("date", "")).strip()
            desc = str(tx.get("description", "")).strip()
            amount = round(abs(float(tx.get("amount", 0.0) or 0.0)), 2)
            tx_type = str(tx.get("type", "debit")).lower()

            fingerprint = (date, desc.lower(), amount, tx_type)
            if fingerprint in seen_entries:
                anomalies.append({
                    "issue_type": "Duplicate Transaction",
                    "description": (
                        f"Flagged for human review: Possible duplicate entry '{desc}' "
                        f"for {amount} on {date}."
                    ),
                    "evidence": f"File: {filename}, Date: {date}, Description: {desc}, Amount: {amount}"
                })
            else:
                seen_entries.add(fingerprint)

            if amount > high_value_threshold:
                anomalies.append({
                    "issue_type": "High-Value Outlier",
                    "description": (
                        f"Flagged for human review: Transaction '{desc}' of {amount} "
                        f"exceeds threshold ({high_value_threshold})."
                    ),
                    "evidence": f"File: {filename}, Date: {date}, Description: {desc}, Amount: {amount}"
                })

    return anomalies