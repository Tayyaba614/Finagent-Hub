from pathlib import Path
import fitz
import pandas as pd


def read_document(file_path: str) -> str:
    path = Path(file_path)
    suffix = path.suffix.lower()

    if suffix == ".pdf":
        doc = fitz.open(file_path)
        pages = []
        for page_num, page in enumerate(doc, start=1):
            pages.append(f"--- Page {page_num} ---\n{page.get_text()}")
        return "\n".join(pages)

    if suffix == ".csv":
        df = pd.read_csv(file_path)
        return df.to_string(index=False)

    return path.read_text(encoding="utf-8", errors="ignore")