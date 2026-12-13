import json
import os
from typing import Literal
from google import genai
from pydantic import BaseModel, Field


class TransactionItem(BaseModel):
    date: str = Field(default="")
    description: str = Field(default="")
    amount: float = Field(default=0.0)
    type: Literal["credit", "debit"] = Field(default="debit")


class ExtractedDocument(BaseModel):
    doc_type: str = Field(description="Bank Statement, Invoice, or Other")
    vendor_or_account: str = Field(default="Unknown")
    invoice_number: str = Field(default="N/A")
    total_amount: float = Field(default=0.0)
    transactions: list[TransactionItem] = Field(default_factory=list)


def _get_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not set in environment.")
    return genai.Client(api_key=api_key)


def _fallback_extraction(raw_text: str) -> dict:
    lower_text = (raw_text or "").lower()
    if "invoice" in lower_text:
        doc_type = "Invoice"
    elif "statement" in lower_text or "balance" in lower_text or "debit" in lower_text or "credit" in lower_text:
        doc_type = "Bank Statement"
    else:
        doc_type = "Other"

    return {
        "doc_type": doc_type,
        "vendor_or_account": "Unknown",
        "invoice_number": "N/A",
        "total_amount": 0.0,
        "transactions": [],
    }


def run_extraction_agent(raw_text: str) -> dict:
    if not (raw_text or "").strip():
        return _fallback_extraction("")

    if not os.getenv("GEMINI_API_KEY"):
        return _fallback_extraction(raw_text)

    try:
        client = _get_client()
        prompt = f"""
        Extract structured financial information from the document text below.
- Classify doc_type as 'Bank Statement', 'Invoice', or 'Other'.
- Extract vendor_or_account, invoice_number (use 'N/A' if absent), total_amount, and transactions.
- For each transaction, set type to 'credit' (incoming money) or 'debit' (outgoing money/expense).
- Do not invent figures that are not present in the text.

        Document Text:
        {raw_text[:15000]}
        """
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config={
                "response_mime_type": "application/json",
                "response_schema": ExtractedDocument,
            },
        )
        if not response.text:
            return _fallback_extraction(raw_text)
        data = json.loads(response.text)
        if not isinstance(data, dict):
            return _fallback_extraction(raw_text)
        data.setdefault("doc_type", "Other")
        data.setdefault("vendor_or_account", "Unknown")
        data.setdefault("invoice_number", "N/A")
        data.setdefault("total_amount", 0.0)
        data.setdefault("transactions", [])
        return data
    except Exception:
        return _fallback_extraction(raw_text)