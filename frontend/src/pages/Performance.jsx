import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useDataset } from "../context/DatasetContext";
import {
  Activity,
  RefreshCw,
  TrendingUp,
  AlertCircle,
  TrendingDown,
  Eye,
  HelpCircle,
  Bell,
  X,
  BarChart2,
  RotateCw,
  Inbox,
  UploadCloud,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const API_BASE = "http://localhost:8000";

const DECISION_STYLES = {
  INVEST: { bg: "rgba(34, 197, 94, 0.1)", color: "#22C55E" },
  FIX: { bg: "rgba(245, 158, 11, 0.1)", color: "#f59e0b" },
  KILL: { bg: "rgba(239, 68, 68, 0.1)", color: "#ef4444" },
  MONITOR: { bg: "rgba(56, 189, 248, 0.1)", color: "#38bdf8" },
};

function styleFor(decision) {
  return DECISION_STYLES[decision] || DECISION_STYLES.MONITOR;
}

function fmtMoney(n) {
  if (n === null || n === undefined) return "-";
  return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function fmtPct(n) {
  if (n === null || n === undefined) return "-";
  return `${n.toFixed(1)}%`;
}

function Performance() {
  const { hasDataset } = useDataset();
  const [summary, setSummary] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const dropdownRef = useRef(null);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const [summaryRes, campaignsRes] = await Promise.all([
        fetch(`${API_BASE}/dashboard/summary`),
        fetch(`${API_BASE}/campaigns`),
      ]);
      const summaryData = await summaryRes.json();
      const campaignsData = await campaignsRes.json();

      setSummary(summaryData.data);
      setCampaigns(campaignsData.data || []);
      setError(null);
    } catch (err) {
      setError("Failed to fetch data: " + err.message + " (is the backend running on :8000?)");
    } finally {
      setLoading(false);
    }
  };

  const openCampaign = async (id) => {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const res = await fetch(`${API_BASE}/campaigns/${id}`);
      const data = await res.json();
      setDetail(data);
      setTimeout(() => {
        document.getElementById("root-cause-section")?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (hasDataset) fetchDashboard();   // only fetch when user has an active dataset

    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [hasDataset]);

  const reanalyze = async () => {
    if (!selectedId) return;
    setReanalyzing(true);
    try {
      await fetch(`${API_BASE}/campaigns/${selectedId}/reanalyze`, { method: "POST" });
      await openCampaign(selectedId);
      await fetchDashboard();
    } finally {
      setReanalyzing(false);
    }
  };

  // No dataset in this session -- show empty state without querying the backend
  if (!hasDataset) {
    return (
      <div className="fade-in" style={{ color: "var(--text-primary, #fff)", padding: "1rem" }}>
        <h2 className="page-title" style={{ margin: "0 0 1.5rem 0", fontSize: "1.75rem", fontWeight: "700" }}>
          Performance
        </h2>
        <div style={{ padding: "4rem 2rem", borderRadius: "16px", backgroundColor: "rgba(30, 41, 59, 0.3)", border: "1px dashed rgba(255,255,255,0.12)", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.25rem" }}>
          <div style={{ padding: "1.25rem", borderRadius: "50%", backgroundColor: "rgba(99, 102, 241, 0.08)", color: "var(--accent-hover)" }}>
            <Inbox size={40} />
          </div>
          <h3 style={{ margin: 0, fontSize: "1.3rem", fontWeight: "700", color: "#e2e8f0" }}>
            No performance data available
          </h3>
          <p style={{ margin: "0.5rem 0 0 0", fontSize: "0.95rem", color: "#94a3b8", maxWidth: "420px" }}>
            Import a dataset to generate campaign performance metrics.
          </p>
        </div>
      </div>
    );
  }

  const counts = summary?.decision_counts || { INVEST: 0, FIX: 0, KILL: 0, MONITOR: 0 };
  const chartData = (detail?.metric_history || []).map((m) => ({
    name: m.date,
    Spend: m.cost,
    Revenue: m.revenue,
  }));

  return (
    <div className="fade-in" style={{ color: "var(--text-primary, #fff)", padding: "1rem" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "2rem",
          position: "relative",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <h2 className="page-title" style={{ margin: 0, fontSize: "1.75rem", fontWeight: "700" }}>
              Performance Details (Technical View)
            </h2>

            <div ref={dropdownRef} style={{ position: "relative", display: "inline-block" }}>
              <button
                onClick={() => setShowDropdown(!showDropdown)}
                style={{
                  position: "relative",
                  cursor: "pointer",
                  background: "none",
                  border: "none",
                  padding: "4px",
                  display: "flex",
                  alignItems: "center",
                  outline: "none",
                }}
              >
                <Bell size={22} className="shake" color="#f59e0b" />
                {summary?.active_recommendations?.length > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: "-2px",
                      right: "-2px",
                      backgroundColor: "#ef4444",
                      color: "white",
                      fontSize: "0.7rem",
                      fontWeight: "bold",
                      padding: "1px 5px",
                      borderRadius: "999px",
                    }}
                  >
                    {summary.active_recommendations.length}
                  </span>
                )}
              </button>

              {showDropdown && (
                <div
                  style={{
                    position: "absolute",
                    top: "35px",
                    left: "0",
                    width: "340px",
                    backgroundColor: "#1e293b",
                    border: "1px solid rgba(255, 255, 255, 0.1)",
                    borderRadius: "12px",
                    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.5)",
                    zIndex: 50,
                    padding: "1rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "0.75rem",
                      borderBottom: "1px solid rgba(255,255,255,0.08)",
                      paddingBottom: "0.5rem",
                    }}
                  >
                    <span style={{ fontWeight: "600", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <Bell size={16} color="#f59e0b" /> Active Recommendations
                    </span>
                    <button onClick={() => setShowDropdown(false)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}>
                      <X size={16} />
                    </button>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", maxHeight: "260px", overflowY: "auto" }}>
                    {summary?.active_recommendations?.length ? (
                      summary.active_recommendations.map((rec, i) => {
                        const s = styleFor(rec.decision);
                        return (
                          <div
                            key={i}
                            style={{
                              padding: "0.6rem",
                              backgroundColor: s.bg,
                              borderLeft: `3px solid ${s.color}`,
                              borderRadius: "4px",
                              fontSize: "0.8rem",
                              cursor: "pointer",
                            }}
                            onClick={() => {
                              setShowDropdown(false);
                              openCampaign(rec.campaign_id);
                            }}
                          >
                            <strong style={{ color: s.color, display: "block" }}>
                              {rec.decision}: {rec.campaign_name}
                            </strong>
                            <span style={{ color: "#cbd5e1" }}>{rec.action}</span>
                          </div>
                        );
                      })
                    ) : (
                      <p style={{ color: "#94a3b8", fontSize: "0.85rem", margin: 0 }}>No active recommendations yet.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
          <p style={{ color: "var(--text-secondary, #94a3b8)", margin: "0.25rem 0 0 0", fontSize: "0.9rem" }}>
            The full KFIM (Kill/Fix/Invest/Monitor) classification, KPIs, and history behind the Advisor's recommendations.
          </p>
        </div>
        <button
          onClick={fetchDashboard}
          disabled={loading}
          style={{
            padding: "0.6rem 1.2rem",
            backgroundColor: "var(--primary, #7C5CFF)",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: loading ? "not-allowed" : "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            fontWeight: "500",
          }}
        >
          <RefreshCw size={16} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: "1rem",
            marginBottom: "1.5rem",
            borderRadius: "8px",
            backgroundColor: "#ef444410",
            border: "1px solid #ef4444",
            color: "#ef4444",
          }}
        >
          {error}
        </div>
      )}

      {!loading && !error && summary?.total_campaigns === 0 ? (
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
              Upload CSV/Excel data to begin analysis. The dashboard, KPIs, and KILL/FIX/INVEST/MONITOR decisions
              will populate automatically once your first campaign is imported.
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
      {/* KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: "1rem",
          marginBottom: "2rem",
        }}
      >
        <StatCard label="Total Campaigns" value={loading ? "-" : summary?.total_campaigns || 0} icon={<Activity size={16} color="#7C5CFF" />} color="#fff" />
        <StatCard label="To Invest" value={loading ? "-" : counts.INVEST} icon={<TrendingUp size={16} />} color="#22C55E" bg="rgba(34, 197, 94, 0.05)" border="rgba(34, 197, 94, 0.2)" />
        <StatCard label="To Fix" value={loading ? "-" : counts.FIX} icon={<AlertCircle size={16} />} color="#f59e0b" bg="rgba(245, 158, 11, 0.05)" border="rgba(245, 158, 11, 0.2)" />
        <StatCard label="To Monitor" value={loading ? "-" : counts.MONITOR} icon={<HelpCircle size={16} />} color="#38bdf8" bg="rgba(56, 189, 248, 0.05)" border="rgba(56, 189, 248, 0.2)" />
        <StatCard label="To Kill" value={loading ? "-" : counts.KILL} icon={<TrendingDown size={16} />} color="#ef4444" bg="rgba(239, 68, 68, 0.05)" border="rgba(239, 68, 68, 0.2)" />
      </div>

      {/* Health Score + Best/Worst */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: "1.5rem",
          marginBottom: "2rem",
        }}
      >
        <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "12px", backgroundColor: "rgba(30, 41, 59, 0.4)", border: "1px solid rgba(255,255,255,0.05)", display: "flex", alignItems: "center", gap: "1.5rem" }}>
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "70px",
              height: "70px",
              borderRadius: "50%",
              border: `4px solid ${summary?.health_score >= 60 ? "#22C55E" : summary?.health_score >= 35 ? "#f59e0b" : "#ef4444"}`,
              boxShadow: "0 0 15px rgba(34, 197, 94, 0.15)",
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: "1.3rem", fontWeight: "700" }}>{summary?.health_score ?? "-"}%</span>
          </div>
          <div>
            <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: "600" }}>Marketing Health Score</h4>
            <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "#94a3b8" }}>
              Weighted across all campaign decisions and confidence.
            </p>
          </div>
        </div>

        <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "12px", backgroundColor: "rgba(34, 197, 94, 0.05)", border: "1px solid rgba(34, 197, 94, 0.2)" }}>
          <span style={{ fontSize: "0.8rem", fontWeight: "600", color: "#22C55E" }}>BEST CAMPAIGN</span>
          {summary?.best_campaign ? (
            <>
              <h4 style={{ margin: "0.4rem 0 0 0", fontSize: "1.1rem", fontWeight: "700" }}>{summary.best_campaign.campaign_name}</h4>
              <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "#94a3b8" }}>
                ROI {fmtPct(summary.best_campaign.roi)} -- {summary.best_campaign.decision}
              </p>
            </>
          ) : (
            <p style={{ margin: "0.4rem 0 0 0", color: "#94a3b8", fontSize: "0.85rem" }}>No data yet.</p>
          )}
        </div>

        <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "12px", backgroundColor: "rgba(239, 68, 68, 0.05)", border: "1px solid rgba(239, 68, 68, 0.2)" }}>
          <span style={{ fontSize: "0.8rem", fontWeight: "600", color: "#ef4444" }}>WORST CAMPAIGN</span>
          {summary?.worst_campaign ? (
            <>
              <h4 style={{ margin: "0.4rem 0 0 0", fontSize: "1.1rem", fontWeight: "700" }}>{summary.worst_campaign.campaign_name}</h4>
              <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "#94a3b8" }}>
                ROI {fmtPct(summary.worst_campaign.roi)} -- {summary.worst_campaign.decision}
              </p>
            </>
          ) : (
            <p style={{ margin: "0.4rem 0 0 0", color: "#94a3b8", fontSize: "0.85rem" }}>No data yet.</p>
          )}
        </div>
      </div>

      {/* KPI Summary strip */}
      {summary?.kpi_summary && (
        <div
          className="glass-card"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
            gap: "1rem",
            padding: "1.25rem",
            borderRadius: "12px",
            backgroundColor: "rgba(21, 32, 54, 0.6)",
            border: "1px solid rgba(255,255,255,0.05)",
            marginBottom: "2rem",
          }}
        >
          <MiniStat label="Total Spend" value={fmtMoney(summary.kpi_summary.total_cost)} />
          <MiniStat label="Total Revenue" value={fmtMoney(summary.kpi_summary.total_revenue)} />
          <MiniStat label="Overall ROI" value={fmtPct(summary.kpi_summary.overall_roi)} />
          <MiniStat label="Total Leads" value={fmtMoney(summary.kpi_summary.total_leads)} />
          <MiniStat label="Total Conversions" value={fmtMoney(summary.kpi_summary.total_conversions)} />
          <MiniStat label="Conversion Rate" value={fmtPct(summary.kpi_summary.overall_conversion_rate)} />
        </div>
      )}

      {/* Strategy Table */}
      <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "12px", backgroundColor: "rgba(21, 32, 54, 0.6)", border: "1px solid rgba(255,255,255,0.05)", marginBottom: "2rem" }}>
        <h3 style={{ margin: "0 0 1.25rem 0", fontSize: "1.2rem", fontWeight: "600" }}>Campaign Strategy Map</h3>
        {loading ? (
          <p style={{ color: "#94a3b8" }}>Loading campaigns...</p>
        ) : campaigns.length > 0 ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.95rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8" }}>
                  <th style={{ padding: "0.75rem 1rem", fontWeight: "500" }}>Campaign</th>
                  <th style={{ padding: "0.75rem 1rem", fontWeight: "500" }}>Channel</th>
                  <th style={{ padding: "0.75rem 1rem", fontWeight: "500" }}>Decision</th>
                  <th style={{ padding: "0.75rem 1rem", fontWeight: "500" }}>Confidence</th>
                  <th style={{ padding: "0.75rem 1rem", fontWeight: "500" }}>ROI</th>
                  <th style={{ padding: "0.75rem 1rem", fontWeight: "500" }}>Reason</th>
                  <th style={{ padding: "0.75rem 1rem", fontWeight: "500", textAlign: "center" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((item) => {
                  const s = styleFor(item.decision);
                  const isSelected = selectedId === item.campaign_id;
                  return (
                    <tr
                      key={item.campaign_id}
                      style={{
                        borderBottom: "1px solid rgba(255,255,255,0.05)",
                        height: "3.5rem",
                        backgroundColor: isSelected ? "rgba(124, 92, 255, 0.05)" : "transparent",
                      }}
                    >
                      <td style={{ padding: "0.75rem 1rem", fontWeight: "600" }}>{item.campaign_name}</td>
                      <td style={{ padding: "0.75rem 1rem", color: "#94a3b8" }}>{item.channel_display_name}</td>
                      <td style={{ padding: "0.75rem 1rem" }}>
                        <span style={{ fontWeight: "600", padding: "0.3rem 0.8rem", borderRadius: "6px", fontSize: "0.85rem", backgroundColor: s.bg, color: s.color }}>
                          {item.decision}
                        </span>
                      </td>
                      <td style={{ padding: "0.75rem 1rem", color: s.color, fontWeight: "600" }}>{Math.round(item.confidence * 100)}%</td>
                      <td style={{ padding: "0.75rem 1rem", fontWeight: "600" }}>{fmtPct(item.kpis.roi)}</td>
                      <td style={{ padding: "0.75rem 1rem", color: "#94a3b8", fontSize: "0.85rem", maxWidth: "280px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {item.explanation}
                      </td>
                      <td style={{ padding: "0.75rem 1rem", textAlign: "center" }}>
                        <button
                          onClick={() => openCampaign(item.campaign_id)}
                          style={{
                            padding: "0.4rem 0.8rem",
                            backgroundColor: isSelected ? "#7C5CFF" : "rgba(255,255,255,0.05)",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: "6px",
                            color: isSelected ? "white" : "#9479FF",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                            fontWeight: "500",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.25rem",
                          }}
                        >
                          <Eye size={14} /> {isSelected ? "Viewing" : "View Analysis"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: "center", padding: "2rem", color: "#94a3b8" }}>
            <p style={{ margin: 0 }}>No campaigns yet. Import a dataset from the Advisor home page to get started.</p>
          </div>
        )}
      </div>

      {/* Deep dive */}
      {detail ? (
        <div id="root-cause-section" className="glass-card" style={{ padding: "1.75rem", borderRadius: "12px", backgroundColor: "rgba(30, 41, 59, 0.4)", border: "1px solid rgba(124, 92, 255, 0.15)", opacity: detailLoading ? 0.6 : 1, transition: "opacity 0.2s" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.5rem", borderBottom: "1px solid rgba(255,255,255,0.08)", paddingBottom: "1rem", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              <span style={{ fontSize: "0.75rem", color: "#9479FF", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Deep Dive
              </span>
              <h3 style={{ margin: "0.25rem 0 0 0", fontSize: "1.4rem", fontWeight: "700", color: "#fff" }}>
                {detail.campaign.campaign_name}
              </h3>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <span style={{ fontSize: "0.85rem", color: "#94a3b8" }}>
                Confidence: <strong style={{ color: styleFor(detail.campaign.decision).color }}>{Math.round(detail.campaign.confidence * 100)}%</strong>
              </span>
              <button
                onClick={reanalyze}
                disabled={reanalyzing}
                style={{
                  padding: "0.4rem 0.8rem",
                  backgroundColor: "rgba(124, 92, 255, 0.15)",
                  border: "1px solid rgba(124, 92, 255, 0.3)",
                  borderRadius: "6px",
                  color: "#9479FF",
                  cursor: reanalyzing ? "not-allowed" : "pointer",
                  fontSize: "0.8rem",
                  fontWeight: "500",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.25rem",
                }}
              >
                <RotateCw size={14} className={reanalyzing ? "spin" : ""} /> Re-Analyze
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "2rem" }}>
            <div style={{ backgroundColor: "rgba(15, 23, 42, 0.3)", padding: "1rem", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.03)" }}>
              <h4 style={{ margin: "0 0 1rem 0", fontSize: "0.85rem", color: "#94a3b8", fontWeight: "600" }}>
                Spend vs Revenue (full history)
              </h4>
              <div style={{ width: "100%", height: "200px" }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#9479FF" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#9479FF" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="name" stroke="#64748b" style={{ fontSize: "10px" }} />
                    <YAxis stroke="#64748b" style={{ fontSize: "10px" }} />
                    <Tooltip contentStyle={{ backgroundColor: "#1e293b", borderColor: "rgba(255,255,255,0.1)", color: "#fff" }} />
                    <Area type="monotone" dataKey="Revenue" stroke="#9479FF" strokeWidth={2} fillOpacity={1} fill="url(#colorRev)" />
                    <Area type="monotone" dataKey="Spend" stroke="#ef4444" strokeWidth={1} strokeDasharray="4 4" fill="none" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div>
                <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", color: "#38bdf8", fontWeight: "600" }}>
                  Why {detail.campaign.decision}?
                </h4>
                <p style={{ margin: 0, color: "#cbd5e1", fontSize: "0.85rem", lineHeight: "1.6" }}>{detail.campaign.explanation}</p>
              </div>

              <div style={{ backgroundColor: "rgba(255,255,255,0.02)", padding: "1rem", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.05)" }}>
                <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", color: "#34d399", fontWeight: "600" }}>
                  Recommended Actions
                </h4>
                <ul style={{ margin: 0, paddingLeft: "1.2rem", color: "#a7f3d0", fontSize: "0.85rem", lineHeight: "1.6" }}>
                  {detail.campaign.recommendations.map((r, i) => (
                    <li key={i}>{r.action}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            padding: "3rem 2rem",
            borderRadius: "12px",
            backgroundColor: "rgba(30, 41, 59, 0.2)",
            border: "1px dashed rgba(255,255,255,0.1)",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1rem",
            color: "#94a3b8",
          }}
        >
          <div style={{ padding: "1rem", borderRadius: "50%", backgroundColor: "rgba(124, 92, 255, 0.05)", color: "#7C5CFF" }}>
            <BarChart2 size={32} />
          </div>
          <div>
            <h4 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "600", color: "#cbd5e1" }}>No Campaign Selected</h4>
            <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.85rem", color: "#64748b" }}>
              Click "View Analysis" for any campaign above to inspect metrics and the explanation behind its decision.
            </p>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

function StatCard({ label, value, icon, color, bg, border }) {
  return (
    <div
      className="glass-card"
      style={{
        padding: "1rem",
        borderRadius: "12px",
        backgroundColor: bg || "rgba(30, 41, 59, 0.5)",
        border: `1px solid ${border || "rgba(255, 255, 255, 0.05)"}`,
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: bg ? color : "#94a3b8" }}>
        <span style={{ fontSize: "0.8rem", fontWeight: "600" }}>{label}</span>
        {icon}
      </div>
      <p style={{ fontSize: "1.5rem", fontWeight: "700", margin: "0.4rem 0 0 0", color }}>{value}</p>
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <div>
      <span style={{ fontSize: "0.75rem", color: "#94a3b8", display: "block" }}>{label}</span>
      <span style={{ fontSize: "1.1rem", fontWeight: "700" }}>{value}</span>
    </div>
  );
}

export default Performance;
