def run_analysis_agent(extracted_docs: list[dict]) -> dict:
    total_income = 0.0
    total_expense = 0.0
    transaction_count = 0

    for doc in extracted_docs:
        doc_type = str(doc.get("doc_type", "")).lower()
        if "statement" in doc_type:
            for tx in doc.get("transactions", []):
                amount = abs(float(tx.get("amount", 0.0) or 0.0))
                tx_type = str(tx.get("type", "debit")).lower()
                if tx_type == "credit":
                    total_income += amount
                else:
                    total_expense += amount
                transaction_count += 1

    net_cash_flow = round(total_income - total_expense, 2)

    return {
        "total_income": round(total_income, 2),
        "total_expense": round(total_expense, 2),
        "net_cash_flow": net_cash_flow,
        "transaction_count": transaction_count,
        "documents_analyzed": len(extracted_docs),
    }