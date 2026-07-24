import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { TrendingUp, TrendingDown, Minus, Clock, Inbox } from "lucide-react";
import { useDataset } from "../context/DatasetContext";

const API_BASE = "http://localhost:8000";

const KFIM_COLOR = { KILL: "var(--danger)", FIX: "var(--warning)", INVEST: "var(--success)", MONITOR: "var(--neutral)" };

const TREND_META = {
  Improved: { icon: TrendingUp, color: "var(--success)" },
  Declined: { icon: TrendingDown, color: "var(--danger)" },
  Stable: { icon: Minus, color: "var(--neutral)" },
  "Not enough history yet": { icon: Clock, color: "var(--neutral)" },
};

function fmtDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function EmptyState({ title, description }) {
  return (
    <div style={{ padding: "4rem 2rem", borderRadius: "16px", backgroundColor: "var(--bg-secondary)", border: "1px dashed rgba(255,255,255,0.12)", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "1.25rem" }}>
      <div style={{ padding: "1.25rem", borderRadius: "50%", backgroundColor: "rgba(99, 102, 241, 0.08)", color: "var(--accent-hover)" }}>
        <Inbox size={40} />
      </div>
      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "700" }}>{title}</h3>
      <p style={{ margin: 0, color: "var(--text-secondary)", maxWidth: "400px" }}>{description}</p>
      <Link to="/" style={{ padding: "0.7rem 1.4rem", backgroundColor: "var(--accent-color)", color: "white", borderRadius: "8px", fontWeight: "600", fontSize: "0.9rem", textDecoration: "none" }}>
        Import Dataset
      </Link>
    </div>
  );
}

function History() {
  const { hasDataset } = useDataset();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!hasDataset) return;   // no dataset in this session -- do not fetch
    setLoading(true);
    fetch(`${API_BASE}/advisor/history`)
      .then((res) => res.json())
      .then((json) => { setData(json.data); setError(null); })
      .catch((err) => setError("Failed to fetch history: " + err.message))
      .finally(() => setLoading(false));
  }, [hasDataset]);

  if (!hasDataset) {
    return (
      <div className="fade-in" style={{ padding: "1rem" }}>
        <h2 className="page-title" style={{ fontSize: "1.6rem" }}>Did my business improve?</h2>
        <EmptyState
          title="No analyses yet"
          description="Upload a dataset to start building your analysis history."
        />
      </div>
    );
  }

  return (
    <div className="fade-in" style={{ padding: "1rem" }}>
      <h2 className="page-title" style={{ fontSize: "1.6rem" }}>Did my business improve?</h2>
      <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem" }}>
        Every time a campaign is re-analyzed, its decision is recorded -- this is that real history, not a projected trend.
      </p>

      {error && (
        <div style={{ padding: "1rem", marginBottom: "1.5rem", borderRadius: "8px", backgroundColor: "rgba(239,68,68,0.08)", border: "1px solid var(--danger)", color: "var(--danger)" }}>{error}</div>
      )}

      {!loading && data?.total_campaigns === 0 ? (
        <EmptyState
          title="No analyses yet"
          description="Upload a dataset to start building your analysis history."
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          {data?.campaigns.map((c) => {
            const trend = TREND_META[c.trend] || TREND_META.Stable;
            const TrendIcon = trend.icon;
            return (
              <div key={c.campaign_id} className="glass-card" style={{ padding: "1.5rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "700" }}>{c.campaign_name}</h3>
                    <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{c.channel_display_name}</span>
                  </div>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.85rem", fontWeight: "700", color: trend.color }}>
                    <TrendIcon size={16} /> {c.trend}
                  </span>
                </div>
                <div style={{ display: "flex", gap: "0.6rem", overflowX: "auto", paddingBottom: "0.25rem" }}>
                  {c.events.map((e, i) => (
                    <div key={i} style={{ flexShrink: 0, minWidth: "120px", padding: "0.6rem 0.85rem", borderRadius: "10px", backgroundColor: "rgba(255,255,255,0.03)", borderLeft: `3px solid ${KFIM_COLOR[e.decision]}` }}>
                      <strong style={{ fontSize: "0.85rem", color: KFIM_COLOR[e.decision] }}>{e.decision}</strong>
                      <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)", marginTop: "0.2rem" }}>{fmtDate(e.date)}</div>
                      <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>{Math.round(e.confidence * 100)}% confidence</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default History;
