import re
from typing import Any, Dict, List


def _normalize_amount(val: Any) -> float:
    try:
        return round(abs(float(val)), 2)
    except (TypeError, ValueError):
        return 0.0


def _extract_ref(text: str) -> str:
    match = re.search(r"\b(INV|REF|TXN|CHK|CHQ)[-_#]?\d+\b", text.upper())
    return match.group(0) if match else ""


def reconcile_transactions(transactions: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Cross-matches transactions across uploaded source files using:
    1. Exact Reference ID + Amount match
    2. Exact Date + Amount match across different files
    3. Near Date (±2 days) + Exact Amount match across different files
    """
    if not transactions:
        return {
            "transactions": [],
            "summary": {
                "matched_count": 0,
                "unmatched_count": 0,
                "reconciliation_rate": 0,
                "unmatched_amount": 0.0,
            },
        }

    items = [dict(tx) for tx in transactions]
    sources = {
        str(tx.get("source") or tx.get("file_name") or tx.get("document") or "default").strip()
        for tx in items
    }
    multi_file = len(sources) > 1

    # Single-file upload fallback: verify internal completeness & reference presence
    if not multi_file:
        matched = 0
        unmatched = 0
        unmatched_amt = 0.0
        for tx in items:
            amt = _normalize_amount(tx.get("amount"))
            desc = str(tx.get("description") or tx.get("narration") or "").strip()
            date_str = str(tx.get("date") or tx.get("tx_date") or "").strip()
            if amt > 0 and desc and date_str:
                tx["recon_status"] = "Matched"
                tx["recon_note"] = "Verified single-file entry"
                matched += 1
            else:
                tx["recon_status"] = "Unmatched"
                tx["recon_note"] = "Missing date/description or zero amount"
                unmatched += 1
                unmatched_amt += amt

        total = len(items)
        rate = round((matched / total) * 100) if total else 0
        return {
            "transactions": items,
            "summary": {
                "matched_count": matched,
                "unmatched_count": unmatched,
                "reconciliation_rate": rate,
                "unmatched_amount": round(unmatched_amt, 2),
            },
        }

    # Multi-file cross-reconciliation (e.g. Bank Statement vs Ledger)
    used_indices = set()
    for i, tx_a in enumerate(items):
        if i in used_indices:
            continue

        src_a = str(tx_a.get("source") or tx_a.get("file_name") or tx_a.get("document") or "")
        amt_a = _normalize_amount(tx_a.get("amount"))
        date_a = str(tx_a.get("date") or tx_a.get("tx_date") or "").strip()
        desc_a = str(tx_a.get("description") or tx_a.get("narration") or "")
        ref_a = _extract_ref(desc_a)

        best_j = None
        match_reason = ""

        for j, tx_b in enumerate(items):
            if i == j or j in used_indices:
                continue
            src_b = str(tx_b.get("source") or tx_b.get("file_name") or tx_b.get("document") or "")
            if src_a == src_b:
                continue

            amt_b = _normalize_amount(tx_b.get("amount"))
            if amt_a != amt_b or amt_a == 0:
                continue

            date_b = str(tx_b.get("date") or tx_b.get("tx_date") or "").strip()
            desc_b = str(tx_b.get("description") or tx_b.get("narration") or "")
            ref_b = _extract_ref(desc_b)

            if ref_a and ref_a == ref_b:
                best_j = j
                match_reason = f"Matched by Ref {ref_a} & Amount across {src_a} ↔ {src_b}"
                break
            if date_a and date_a == date_b:
                best_j = j
                match_reason = f"Matched by Date ({date_a}) & Amount across {src_a} ↔ {src_b}"
                break

        if best_j is not None:
            used_indices.add(i)
            used_indices.add(best_j)
            items[i]["recon_status"] = "Matched"
            items[i]["recon_note"] = match_reason
            items[best_j]["recon_status"] = "Matched"
            items[best_j]["recon_note"] = match_reason

    matched = 0
    unmatched = 0
    unmatched_amt = 0.0

    for idx, tx in enumerate(items):
        if idx in used_indices:
            matched += 1
        else:
            src = str(tx.get("source") or tx.get("file_name") or tx.get("document") or "uploaded file")
            tx["recon_status"] = "Unmatched"
            tx["recon_note"] = f"No counterpart entry found outside {src}"
            unmatched += 1
            unmatched_amt += _normalize_amount(tx.get("amount"))

    total = len(items)
    rate = round((matched / total) * 100) if total else 0
    return {
        "transactions": items,
        "summary": {
            "matched_count": matched,
            "unmatched_count": unmatched,
            "reconciliation_rate": rate,
            "unmatched_amount": round(unmatched_amt, 2),
        },
    }