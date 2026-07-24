"""Data Collection Module -- CSV / Excel import.

Live platform connectors (Facebook, Instagram, TikTok, Google Ads, Google
Analytics) need OAuth credentials that aren't available yet, so for now
CSV/Excel is the real, working ingestion path. Column names are matched
flexibly so exports from different tools/platforms can be dropped in as-is.
"""

from datetime import date

import pandas as pd

COLUMN_ALIASES = {
    "campaign_name": {"campaign", "campaign_name", "name"},
    "channel": {"channel", "platform", "source", "channel_name"},
    "date": {"date", "day", "report_date"},
    "reach": {"reach"},
    "impressions": {"impressions", "impr", "views"},
    "engagement": {"engagement", "engagements", "interactions"},
    "clicks": {"clicks", "link_clicks"},
    "leads": {"leads"},
    "conversions": {"conversions", "purchases", "orders", "sales_count"},
    "cost": {"cost", "spend", "ad_spend", "amount_spent"},
    "revenue": {"revenue", "sales", "value", "conversion_value"},
}

REQUIRED_FIELDS = ("campaign_name", "cost")
NUMERIC_FIELDS = ("reach", "impressions", "engagement", "clicks", "leads", "conversions", "cost", "revenue")


def _normalize(col: str) -> str:
    return str(col).strip().lower().replace(" ", "_").replace("-", "_")


def _build_column_map(columns) -> dict:
    normalized = {col: _normalize(col) for col in columns}
    col_map = {}
    for canonical, aliases in COLUMN_ALIASES.items():
        for col, norm in normalized.items():
            if norm in aliases:
                col_map[canonical] = col
                break
    return col_map


def parse_marketing_file(file_path: str) -> list:
    if file_path.lower().endswith((".xlsx", ".xls")):
        df = pd.read_excel(file_path)
    else:
        df = pd.read_csv(file_path)

    col_map = _build_column_map(df.columns)
    missing = [f for f in REQUIRED_FIELDS if f not in col_map]
    if missing:
        raise ValueError(
            f"Missing required column(s): {', '.join(missing)}. "
            "Expected at least a campaign name column and a cost/spend column."
        )

    rows = []
    for _, record in df.iterrows():
        campaign_name = str(record[col_map["campaign_name"]]).strip()
        if not campaign_name or campaign_name.lower() == "nan":
            continue

        channel = "csv"
        if "channel" in col_map and pd.notna(record[col_map["channel"]]):
            channel = str(record[col_map["channel"]]).strip().lower().replace(" ", "_")

        parsed_date = date.today()
        if "date" in col_map and pd.notna(record[col_map["date"]]):
            parsed_date = pd.to_datetime(record[col_map["date"]]).date()

        def _num(field: str) -> float:
            if field not in col_map:
                return 0.0
            val = record[col_map[field]]
            return float(val) if pd.notna(val) else 0.0

        rows.append(
            {
                "campaign_name": campaign_name,
                "channel": channel,
                "date": parsed_date,
                **{field: _num(field) for field in NUMERIC_FIELDS},
            }
        )

    if not rows:
        raise ValueError("No valid rows found in the uploaded file.")
    return rows
