def run_validation_agent(extracted_docs: list[dict]) -> list[dict]:
    flags: list[dict] = []

    invoices = [
        doc for doc in extracted_docs
        if "invoice" in str(doc.get("doc_type", "")).lower()
    ]
    statements = [
        doc for doc in extracted_docs
        if "statement" in str(doc.get("doc_type", "")).lower()
    ]

    statement_txs: list[dict] = []
    for stmt in statements:
        for tx in stmt.get("transactions", []):
            tx_copy = dict(tx)
            tx_copy["source_file"] = stmt.get("filename", "Bank Statement")
            statement_txs.append(tx_copy)

    for inv in invoices:
        inv_num = str(inv.get("invoice_number", "N/A")).strip()
        vendor = str(inv.get("vendor_or_account", "Unknown")).strip()
        inv_file = inv.get("filename", "Invoice")
        inv_total = abs(float(inv.get("total_amount", 0.0) or 0.0))

        if not inv_num or inv_num.upper() == "N/A":
            flags.append({
                "issue_type": "Missing Field",
                "description": f"Invoice '{inv_file}' for '{vendor}' is missing an invoice number.",
                "evidence": f"Source: {inv_file}, Vendor: {vendor}, Total: {inv_total}"
            })

        if inv_total <= 0:
            flags.append({
                "issue_type": "Missing Amount",
                "description": f"Invoice '{inv_num}' ({inv_file}) has zero or missing total amount.",
                "evidence": f"Source: {inv_file}, Invoice #: {inv_num}"
            })

        vendor_key = vendor.lower().split()[0] if vendor else ""
        matched_tx = None
        if len(vendor_key) >= 3:
            matched_tx = next(
                (tx for tx in statement_txs if vendor_key in str(tx.get("description", "")).lower()),
                None
            )

        if matched_tx and inv_total > 0:
            paid_amount = abs(float(matched_tx.get("amount", 0.0) or 0.0))
            diff = round(inv_total - paid_amount, 2)
            if abs(diff) > 0.01:
                flags.append({
                    "issue_type": "Cross-Document Mismatch",
                    "description": (
                        f"Flagged for human review: Invoice {inv_num} ({vendor}) shows {inv_total}, "
                        f"while bank payment shows {paid_amount} (difference: {diff})."
                    ),
                    "evidence": (
                        f"Invoice file: {inv_file} ({inv_total}) vs "
                        f"Statement file: {matched_tx.get('source_file')} ({paid_amount})"
                    )
                })

    return flags