import json
import os
from google import genai


def _get_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not set in environment.")
    return genai.Client(api_key=api_key)


def run_reporting_agent(metrics: dict, flags: list[dict], extracted_docs: list[dict]) -> str:
    client = _get_client()
    prompt = f"""
    You are the Reporting Agent for FinAgent Hub.
    Produce a concise, clear financial review report based strictly on the provided data.
    Rules:
    - Do not invent numbers or facts not present in the input.
    - Never declare confirmed fraud; always describe unusual items as 'Flagged for Human Review'.
    - Include supporting evidence for each flagged item.

    Metrics:
    {json.dumps(metrics, indent=2)}

    Flags:
    {json.dumps(flags, indent=2)}

    Extracted Documents Summary:
    {json.dumps([{"filename": d.get("filename"), "doc_type": d.get("doc_type"), "total_amount": d.get("total_amount")} for d in extracted_docs], indent=2)}

    Format with headings:
    1. Executive Summary
    2. Financial Metrics Overview
    3. Flagged Items for Human Review
    4. Recommended Next Steps
    """
    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
    )
    return response.text or "Report could not be generated."