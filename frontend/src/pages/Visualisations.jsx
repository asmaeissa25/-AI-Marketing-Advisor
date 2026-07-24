import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useDataset } from "../context/DatasetContext";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ScatterChart,
  Scatter,
  Cell,
} from "recharts";
import { BarChart3, PieChart, Activity, Sparkles, Inbox, UploadCloud } from "lucide-react";

const API_BASE = "http://localhost:8000";

const DECISION_COLORS = { INVEST: "#22C55E", FIX: "#f59e0b", KILL: "#ef4444", MONITOR: "#38bdf8" };

function fmtMoney(n) {
  if (n === null || n === undefined) return "-";
  return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function Visualisations() {
  const { hasDataset } = useDataset();
  const [campaigns, setCampaigns] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [campaignsRes, summaryRes] = await Promise.all([
        fetch(`${API_BASE}/campaigns`),
        fetch(`${API_BASE}/dashboard/summary`),
      ]);
      const campaignsData = await campaignsRes.json();
      const summaryData = await summaryRes.json();
      setCampaigns(campaignsData.data || []);
      setSummary(summaryData.data || null);
      setError(null);
    } catch (err) {
      setError("Failed to fetch data: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasDataset) fetchData();   // only fetch when user has an active dataset
  }, [hasDataset]);

  // No dataset in this session -- show empty state without rendering charts
  if (!hasDataset) {
    return (
      <div className="fade-in" style={{ color: "#fff", padding: "1rem" }}>
        <div style={{ marginBottom: "2rem" }}>
          <h2 className="page-title" style={{ margin: 0, fontSize: "1.75rem", fontWeight: "700" }}>
            Strategic Analysis Center
          </h2>
        </div>
        <div style={{ padding: "4rem 2rem", borderRadius: "16px", backgroundColor: "rgba(30, 41, 59, 0.3)", border: "1px dashed rgba(255,255,255,0.12)", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.25rem" }}>
          <div style={{ padding: "1.25rem", borderRadius: "50%", backgroundColor: "rgba(99, 102, 241, 0.08)", color: "var(--accent-hover)" }}>
            <Inbox size={40} />
          </div>
          <h3 style={{ margin: 0, fontSize: "1.3rem", fontWeight: "700", color: "#e2e8f0" }}>
            No insights available
          </h3>
          <p style={{ margin: "0.5rem 0 0 0", fontSize: "0.95rem", color: "#94a3b8", maxWidth: "420px" }}>
            Upload campaign data to generate AI insights.
          </p>
        </div>
      </div>
    );
  }

  const spendRevenueData = campaigns.map((c) => ({
    name: c.campaign_name,
    Spend: Math.round(c.kpis.total_cost || 0),
    Revenue: Math.round(c.kpis.total_revenue || 0),
  }));

  const funnelData = campaigns.map((c) => ({
    name: c.campaign_name,
    CTR: c.kpis.ctr ?? 0,
    ConvRate: c.kpis.conversion_rate ?? 0,
  }));

  const scatterData = {
    invest: campaigns.filter((c) => c.decision === "INVEST").map((c) => ({ cpa: c.kpis.cpa, roi: c.kpis.roi, name: c.campaign_name })),
    fix: campaigns.filter((c) => c.decision === "FIX").map((c) => ({ cpa: c.kpis.cpa, roi: c.kpis.roi, name: c.campaign_name })),
    monitor: campaigns.filter((c) => c.decision === "MONITOR").map((c) => ({ cpa: c.kpis.cpa, roi: c.kpis.roi, name: c.campaign_name })),
    kill: campaigns.filter((c) => c.decision === "KILL").map((c) => ({ cpa: c.kpis.cpa, roi: c.kpis.roi, name: c.campaign_name })),
  };

  const counts = summary?.decision_counts || { INVEST: 0, FIX: 0, KILL: 0, MONITOR: 0 };
  const distributionData = [
    { name: "Invest", quantity: counts.INVEST, fill: DECISION_COLORS.INVEST },
    { name: "Fix", quantity: counts.FIX, fill: DECISION_COLORS.FIX },
    { name: "Monitor", quantity: counts.MONITOR, fill: DECISION_COLORS.MONITOR },
    { name: "Kill", quantity: counts.KILL, fill: DECISION_COLORS.KILL },
  ];

  const killSpend = campaigns.filter((c) => c.decision === "KILL").reduce((sum, c) => sum + (c.kpis.total_cost || 0), 0);
  const investRois = campaigns.filter((c) => c.decision === "INVEST").map((c) => c.kpis.roi).filter((v) => v !== null);
  const avgInvestRoi = investRois.length ? investRois.reduce((a, b) => a + b, 0) / investRois.length : null;

  return (
    <div className="fade-in" style={{ color: "#fff", padding: "1rem" }}>
      <div style={{ marginBottom: "2rem" }}>
        <h2 className="page-title" style={{ margin: 0, fontSize: "1.75rem", fontWeight: "700" }}>
          Strategic Analysis Center
        </h2>
        <p style={{ color: "#94a3b8", margin: "0.25rem 0 0 0", fontSize: "0.9rem" }}>
          Cross-channel performance, computed live from your imported campaign data.
        </p>
      </div>

      {error && (
        <div style={{ padding: "1rem", marginBottom: "1.5rem", borderRadius: "8px", backgroundColor: "#ef444410", border: "1px solid #ef4444", color: "#ef4444" }}>
          {error}
        </div>
      )}

      {!loading && campaigns.length === 0 ? (
        <div
          style={{
            padding: "4rem 2rem",
            borderRadius: "16px",
            backgroundColor: "rgba(30, 41, 59, 0.3)",
            border: "1px dashed rgba(255,255,255,0.12)",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1.25rem",
          }}
        >
          <div style={{ padding: "1.25rem", borderRadius: "50%", backgroundColor: "rgba(124, 92, 255, 0.08)", color: "#9479FF" }}>
            <Inbox size={40} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.3rem", fontWeight: "700", color: "#e2e8f0" }}>
              No marketing data uploaded yet.
            </h3>
            <p style={{ margin: "0.5rem 0 0 0", fontSize: "0.95rem", color: "#94a3b8", maxWidth: "420px" }}>
              These charts compute live from your imported campaigns -- upload CSV/Excel data to begin analysis.
            </p>
          </div>
          <Link
            to="/"
            style={{
              marginTop: "0.5rem",
              padding: "0.7rem 1.4rem",
              backgroundColor: "var(--primary, #7C5CFF)",
              color: "white",
              borderRadius: "8px",
              fontWeight: "600",
              fontSize: "0.9rem",
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <UploadCloud size={16} /> Upload Marketing Data
          </Link>
        </div>
      ) : (
        <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(450px, 1fr))", gap: "1.5rem", marginBottom: "1.5rem" }}>
        {/* Chart 1: Spend vs Revenue per campaign */}
        <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "12px", backgroundColor: "rgba(30, 41, 59, 0.4)", border: "1px solid rgba(255,255,255,0.05)", height: "420px", display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
            <Activity size={18} color="#7C5CFF" />
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "600" }}>Spend vs Revenue by Campaign</h3>
          </div>
          <div style={{ width: "100%", height: "320px", flex: 1 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spendRevenueData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="#64748b" style={{ fontSize: "10px" }} hide={spendRevenueData.length > 6} />
                <YAxis stroke="#64748b" style={{ fontSize: "11px" }} />
                <Tooltip contentStyle={{ backgroundColor: "#1e293b", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} />
                <Legend verticalAlign="top" height={36} />
                <Bar dataKey="Spend" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Revenue" fill="#7C5CFF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: CTR vs Conversion Rate per campaign */}
        <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "12px", backgroundColor: "rgba(30, 41, 59, 0.4)", border: "1px solid rgba(255,255,255,0.05)", height: "420px", display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
            <BarChart3 size={18} color="#34d399" />
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "600" }}>CTR vs Conversion Rate by Campaign</h3>
          </div>
          <div style={{ width: "100%", height: "320px", flex: 1 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="#64748b" style={{ fontSize: "10px" }} hide={funnelData.length > 6} />
                <YAxis stroke="#64748b" style={{ fontSize: "11px" }} />
                <Tooltip contentStyle={{ backgroundColor: "#1e293b", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} />
                <Legend verticalAlign="top" height={36} />
                <Bar dataKey="CTR" name="CTR (%)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ConvRate" name="Conversion Rate (%)" fill="#34d399" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "1.5rem" }}>
        {/* Chart 3: Scatter Plot Framework Zones */}
        <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "12px", backgroundColor: "rgba(21, 32, 54, 0.6)", border: "1px solid rgba(255,255,255,0.05)", height: "460px", display: "flex", flexDirection: "column" }}>
          <div style={{ marginBottom: "1rem" }}>
            <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "600" }}>Portfolio Matrix (CPA vs ROI)</h3>
          </div>

          {killSpend > 0 && (
            <div style={{ display: "flex", alignItems: "start", gap: "0.5rem", backgroundColor: "rgba(245, 158, 11, 0.1)", border: "1px solid rgba(245, 158, 11, 0.2)", padding: "0.75rem", borderRadius: "8px", marginBottom: "1rem" }}>
              <Sparkles size={16} color="#f59e0b" style={{ marginTop: "2px", flexShrink: 0 }} />
              <p style={{ margin: 0, fontSize: "0.85rem", color: "#e2e8f0", lineHeight: "1.4" }}>
                <strong style={{ color: "#f59e0b" }}>Insight:</strong> {counts.KILL} campaign(s) are flagged KILL, representing{" "}
                <span style={{ color: "#ef4444", fontWeight: "bold" }}>{fmtMoney(killSpend)}</span> in spend that could be reallocated.
                {avgInvestRoi !== null && (
                  <>
                    {" "}Meanwhile INVEST campaigns average <span style={{ color: "#22C55E", fontWeight: "bold" }}>{avgInvestRoi.toFixed(1)}%</span> ROI.
                  </>
                )}
              </p>
            </div>
          )}

          <div style={{ width: "100%", height: "320px", flex: 1 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 20, right: 20, bottom: 10, left: -10 }}>
                <XAxis dataKey="cpa" type="number" name="CPA" stroke="#64748b" label={{ value: "Cost Per Acquisition", position: "insideBottom", offset: -5, fill: "#64748b", fontSize: "11px" }} style={{ fontSize: "11px" }} />
                <YAxis dataKey="roi" type="number" name="ROI" stroke="#64748b" label={{ value: "ROI (%)", angle: -90, position: "insideLeft", offset: 0, fill: "#64748b", fontSize: "11px" }} style={{ fontSize: "11px" }} />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ backgroundColor: "#1e293b", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} />
                <Legend verticalAlign="top" height={36} />
                <Scatter name="Invest" data={scatterData.invest} fill={DECISION_COLORS.INVEST} shape="circle" />
                <Scatter name="Fix" data={scatterData.fix} fill={DECISION_COLORS.FIX} shape="triangle" />
                <Scatter name="Monitor" data={scatterData.monitor} fill={DECISION_COLORS.MONITOR} shape="diamond" />
                <Scatter name="Kill" data={scatterData.kill} fill={DECISION_COLORS.KILL} shape="square" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Decision distribution */}
        <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "12px", backgroundColor: "rgba(30, 41, 59, 0.4)", border: "1px solid rgba(255,255,255,0.05)", height: "460px", display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.5rem" }}>
            <PieChart size={18} color="#a855f7" />
            <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "600" }}>Decision Distribution</h3>
          </div>
          <div style={{ width: "100%", height: "320px", flex: 1 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distributionData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="#64748b" style={{ fontSize: "11px" }} />
                <YAxis stroke="#64748b" style={{ fontSize: "11px" }} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "#1e293b", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} />
                <Bar dataKey="quantity" radius={[6, 6, 0, 0]}>
                  {distributionData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

export default Visualisations;
