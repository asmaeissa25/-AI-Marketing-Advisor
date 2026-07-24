import { useState, useEffect, useRef } from "react";
import {
  UploadCloud, X, CheckCircle2, Sparkles, ChevronRight,
  AlertTriangle, Eye, Zap, Brain, Target, BarChart2, ArrowRight,
  TrendingUp, TrendingDown, Activity,
} from "lucide-react";
import { useDataset } from "../context/DatasetContext";

const API_BASE = "http://localhost:8000";

const KFIM = {
  KILL: {
    label: "KILL",
    color: "#EF4444",
    bg: "rgba(239,68,68,0.10)",
    border: "rgba(239,68,68,0.25)",
    light: "rgba(239,68,68,0.05)",
    gradient: "linear-gradient(135deg, rgba(239,68,68,0.18) 0%, rgba(239,68,68,0.04) 60%, transparent 100%)",
    shadow: "rgba(239,68,68,0.15)",
  },
  FIX: {
    label: "FIX",
    color: "#F59E0B",
    bg: "rgba(245,158,11,0.10)",
    border: "rgba(245,158,11,0.25)",
    light: "rgba(245,158,11,0.05)",
    gradient: "linear-gradient(135deg, rgba(245,158,11,0.18) 0%, rgba(245,158,11,0.04) 60%, transparent 100%)",
    shadow: "rgba(245,158,11,0.12)",
  },
  INVEST: {
    label: "INVEST",
    color: "#22C55E",
    bg: "rgba(34,197,94,0.10)",
    border: "rgba(34,197,94,0.25)",
    light: "rgba(34,197,94,0.05)",
    gradient: "linear-gradient(135deg, rgba(34,197,94,0.18) 0%, rgba(34,197,94,0.04) 60%, transparent 100%)",
    shadow: "rgba(34,197,94,0.12)",
  },
  MONITOR: {
    label: "MONITOR",
    color: "#38BDF8",
    bg: "rgba(56,189,248,0.10)",
    border: "rgba(56,189,248,0.25)",
    light: "rgba(56,189,248,0.05)",
    gradient: "linear-gradient(135deg, rgba(56,189,248,0.18) 0%, rgba(56,189,248,0.04) 60%, transparent 100%)",
    shadow: "rgba(56,189,248,0.12)",
  },
};

const SECTIONS = [
  { decision: "KILL",    title: "Stop Immediately",      sub: "Campaigns losing money — act now" },
  { decision: "FIX",     title: "Fix & Improve",         sub: "Underperforming — needs attention" },
  { decision: "INVEST",  title: "Scale Up",              sub: "High-performers ready to grow" },
  { decision: "MONITOR", title: "Keep Watching",         sub: "Stable — monitor for changes" },
];

const ACTION_BUTTONS = {
  KILL:    ["Pause Campaign", "Move Budget", "Archive Campaign"],
  FIX:     ["Improve Creative", "Improve Landing Page", "Change Audience", "Upload New Creative"],
  INVEST:  ["Increase Budget", "Duplicate Campaign", "Launch Retargeting"],
  MONITOR: ["Collect More Data", "Review in 5 Days"],
};

const PROCESSING_STEPS = [
  "Reading your dataset...",
  "Cleaning marketing data...",
  "Calculating KPIs...",
  "Analyzing campaign performance...",
  "Applying the KFIM Decision Framework...",
  "Detecting opportunities...",
  "Generating AI recommendations...",
  "Preparing your business report...",
];

const PLACEHOLDER_DIALOGS = [
  "Move Budget", "Increase Budget", "Improve Landing Page",
  "Launch Retargeting", "Improve Creative",
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtEvidence(e) {
  if (e.value === null || e.value === undefined) return "-";
  if (e.format === "currency") return `$${Number(e.value).toFixed(2)}`;
  if (e.format === "pct")      return `${Number(e.value).toFixed(1)}%`;
  if (e.format === "x")        return `${Number(e.value).toFixed(2)}x`;
  if (e.format === "count")    return Math.round(e.value).toLocaleString();
  return e.value;
}

function fmtImpact(impact) {
  if (!impact) return null;
  if ((impact.type === "savings" || impact.type === "revenue_lift") && impact.value)
    return `$${Math.round(impact.value).toLocaleString()}/mo`;
  if (impact.type === "lead_increase" && impact.value)
    return `+${Math.round(impact.value)} leads/mo`;
  return null;
}

function CountUp({ value, prefix = "" }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (!value) return;
    const t0 = performance.now();
    const dur = 1000;
    let frame;
    const tick = (now) => {
      const p = Math.min((now - t0) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(value * eased);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{prefix}{Math.round(display).toLocaleString()}</>;
}

function DrawerSection({ icon, label, children }) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.65rem" }}>
        <span style={{ color: "#475569", display: "flex" }}>{icon}</span>
        <span style={{ fontSize: "0.6rem", fontWeight: "800", color: "#475569", textTransform: "uppercase", letterSpacing: "0.1em" }}>
          {label}
        </span>
      </div>
      {children}
    </div>
  );
}

function Dialog({ open, title, onClose, children }) {
  if (!open) return null;
  return (
    <div
      style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 400 }}
      onClick={onClose}
    >
      <div
        className="glass-card"
        style={{ width: "440px", maxWidth: "90vw", padding: "1.75rem", backgroundColor: "#1e293b" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1rem" }}>
          <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "700" }}>{title}</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer" }}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ── Compact Decision Card ─────────────────────────────────────────────────────

function CompactCard({ card, index, onViewDetails }) {
  const meta = KFIM[card.decision] || KFIM.MONITOR;
  const impactStr = fmtImpact(card.impact);
  const confidencePct = Math.round(card.confidence * 100);
  const roi = card.kpis?.roi ?? null;
  const hasRoi = roi != null;

  return (
    <div
      className="advisor-card"
      style={{
        animation: `fadeIn 0.4s ease ${index * 0.06}s both`,
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        minHeight: "210px",
        background: `${meta.gradient}, rgba(13,18,30,0.9)`,
        borderTop: `2px solid ${meta.color}`,
        border: `1px solid ${meta.border}`,
        borderTop: `2px solid ${meta.color}`,
        boxShadow: `0 4px 24px ${meta.shadow}, 0 1px 4px rgba(0,0,0,0.3)`,
      }}
    >
      {/* Top row: badge + priority */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.7rem" }}>
          <span style={{
            fontSize: "0.6rem", fontWeight: "800",
            padding: "0.22rem 0.6rem", borderRadius: "999px",
            color: meta.color, backgroundColor: meta.bg,
            border: `1px solid ${meta.border}`,
            letterSpacing: "0.08em",
          }}>
            {meta.label}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
            <span style={{ fontSize: "0.65rem", color: "#475569", fontWeight: "600" }}>
              {card.channel_display_name}
            </span>
            <div style={{
              width: "22px", height: "22px", borderRadius: "50%",
              backgroundColor: meta.bg, border: `1px solid ${meta.border}`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: "0.58rem", fontWeight: "900", color: meta.color,
            }}>
              {card.priority}
            </div>
          </div>
        </div>

        {/* Campaign name */}
        <h3 style={{
          margin: "0 0 0.45rem 0", fontSize: "0.95rem", fontWeight: "700",
          color: "#f1f5f9", lineHeight: "1.25",
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
        }}>
          {card.campaign_name}
        </h3>

        {/* AI one-liner */}
        <p style={{
          margin: "0 0 0.8rem 0", fontSize: "0.74rem", color: "#94a3b8",
          lineHeight: "1.5",
          overflow: "hidden", display: "-webkit-box",
          WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
        }}>
          🤖 {card.top_action || card.reason}
        </p>
      </div>

      {/* Bottom section: KPI chips + confidence + button */}
      <div>
        {/* Metric chips row */}
        <div style={{ display: "flex", gap: "0.4rem", marginBottom: "0.6rem", flexWrap: "wrap" }}>
          {impactStr && (
            <div style={{
              padding: "0.22rem 0.6rem", borderRadius: "6px",
              backgroundColor: meta.light, border: `1px solid ${meta.border}`,
              fontSize: "0.68rem", fontWeight: "700", color: meta.color,
              display: "flex", alignItems: "center", gap: "0.25rem",
            }}>
              {card.impact.type === "savings" ? "💸" : "📈"} {impactStr}
            </div>
          )}
          {hasRoi && (
            <div style={{
              padding: "0.22rem 0.6rem", borderRadius: "6px",
              backgroundColor: roi >= 0 ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
              border: `1px solid ${roi >= 0 ? "rgba(34,197,94,0.2)" : "rgba(239,68,68,0.2)"}`,
              fontSize: "0.68rem", fontWeight: "700",
              color: roi >= 0 ? "#22C55E" : "#EF4444",
              display: "flex", alignItems: "center", gap: "0.2rem",
            }}>
              {roi >= 0
                ? <TrendingUp size={10} />
                : <TrendingDown size={10} />}
              ROI {roi.toFixed(1)}%
            </div>
          )}
        </div>

        {/* Confidence bar + label */}
        <div style={{ marginBottom: "0.7rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.25rem" }}>
            <span style={{ fontSize: "0.6rem", color: "#475569", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.06em" }}>AI Confidence</span>
            <span style={{ fontSize: "0.68rem", fontWeight: "800", color: meta.color }}>{confidencePct}%</span>
          </div>
          <div style={{ height: "3px", borderRadius: "999px", backgroundColor: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
            <div style={{
              height: "100%", width: `${confidencePct}%`,
              background: `linear-gradient(90deg, ${meta.color}99, ${meta.color})`,
              borderRadius: "999px",
              transition: "width 1.1s cubic-bezier(0.16,1,0.3,1)",
            }} />
          </div>
        </div>

        {/* View details button */}
        <button
          onClick={() => onViewDetails(card)}
          style={{
            width: "100%", padding: "0.52rem",
            borderRadius: "9px",
            border: `1px solid ${meta.border}`,
            backgroundColor: meta.light,
            color: meta.color,
            fontSize: "0.72rem", fontWeight: "700",
            cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: "0.3rem",
            transition: "background-color 0.18s ease, border-color 0.18s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = meta.bg; e.currentTarget.style.borderColor = meta.color; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = meta.light; e.currentTarget.style.borderColor = meta.border; }}
        >
          View Full Analysis <ChevronRight size={12} />
        </button>
      </div>
    </div>
  );
}

// ── Detail Drawer ─────────────────────────────────────────────────────────────

function DetailDrawer({ card, onClose, onChanged, onNotify }) {
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [editName, setEditName] = useState(card.campaign_name);

  useEffect(() => { setEditName(card.campaign_name); }, [card]);

  const meta = KFIM[card.decision] || KFIM.MONITOR;
  const confidencePct = Math.round(card.confidence * 100);
  const impactStr = fmtImpact(card.impact);

  const callApi = async (path, options) => {
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}${path}`, options);
      return { ok: res.ok, data: await res.json() };
    } finally { setBusy(false); }
  };

  const handleAction = async (label) => {
    switch (label) {
      case "Pause Campaign":
        await callApi(`/campaigns/${card.campaign_id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "paused" }) });
        onNotify(`"${card.campaign_name}" paused.`); onChanged(); return;
      case "Archive Campaign":
        await callApi(`/campaigns/${card.campaign_id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "archived" }) });
        onNotify(`"${card.campaign_name}" archived.`); onChanged(); return;
      case "Duplicate Campaign": {
        const { data } = await callApi(`/campaigns/${card.campaign_id}/duplicate`, { method: "POST" });
        onNotify(data.message); onChanged(); return;
      }
      case "Review in 5 Days":
      case "Collect More Data":
        await callApi(`/campaigns/${card.campaign_id}/reanalyze`, { method: "POST" });
        onNotify(`"${card.campaign_name}" re-analyzed.`); onChanged(); return;
      case "Upload New Creative": setDialog("creative"); return;
      case "Change Audience": setDialog("Edit Campaign"); return;
      default: setDialog(label);
    }
  };

  const saveEdit = async () => {
    await callApi(`/campaigns/${card.campaign_id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: editName }) });
    setDialog(null); onNotify("Campaign updated."); onChanged();
  };

  const uploadCreative = async (file) => {
    if (!file) return;
    const fd = new FormData(); fd.append("file", file);
    setBusy(true);
    try {
      await fetch(`${API_BASE}/campaigns/${card.campaign_id}/creatives`, { method: "POST", body: fd });
      onNotify("Creative uploaded."); setDialog(null);
    } finally { setBusy(false); }
  };

  const kpis = card.kpis || {};
  const kpiChips = [
    { label: "ROI",        value: kpis.roi        != null ? `${Number(kpis.roi).toFixed(1)}%`              : "—", good: kpis.roi > 0 },
    { label: "ROAS",       value: kpis.roas       != null ? `${Number(kpis.roas).toFixed(2)}x`             : "—", good: kpis.roas >= 2 },
    { label: "CTR",        value: kpis.ctr        != null ? `${Number(kpis.ctr).toFixed(2)}%`              : "—", good: kpis.ctr >= 1 },
    { label: "Conv. Rate", value: kpis.conversion_rate != null ? `${Number(kpis.conversion_rate).toFixed(2)}%` : "—", good: kpis.conversion_rate >= 2 },
    { label: "CPA",        value: kpis.cpa        != null ? `$${Number(kpis.cpa).toFixed(2)}`              : "—", good: null },
    { label: "Confidence", value: `${confidencePct}%`, isAccent: true },
  ];

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: "fixed", inset: 0,
          backgroundColor: "rgba(2,6,23,0.65)",
          backdropFilter: "blur(4px)",
          WebkitBackdropFilter: "blur(4px)",
          zIndex: 100,
          animation: "fadeIn 0.2s ease",
        }}
      />

      {/* Drawer */}
      <div style={{
        position: "fixed", top: 0, right: 0, bottom: 0,
        width: "min(560px, 100vw)",
        background: "linear-gradient(160deg, #0d1117 0%, #0f172a 40%, #111827 100%)",
        borderLeft: `1px solid ${meta.border}`,
        zIndex: 101,
        overflowY: "auto",
        animation: "slideInRight 0.3s cubic-bezier(0.16,1,0.3,1)",
        display: "flex", flexDirection: "column",
        boxShadow: `-20px 0 60px rgba(0,0,0,0.5)`,
      }}>

        {/* Color accent strip at top */}
        <div style={{ height: "3px", background: `linear-gradient(90deg, ${meta.color}, ${meta.color}66, transparent)` }} />

        {/* Sticky header */}
        <div style={{
          padding: "1.1rem 1.3rem",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          backgroundColor: "rgba(13,17,23,0.92)",
          backdropFilter: "blur(8px)",
          position: "sticky", top: 0, zIndex: 2,
          display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "1rem",
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.35rem", flexWrap: "wrap" }}>
              <span style={{
                fontSize: "0.6rem", fontWeight: "800",
                padding: "0.2rem 0.55rem", borderRadius: "999px",
                color: meta.color, backgroundColor: meta.bg,
                border: `1px solid ${meta.border}`, letterSpacing: "0.08em",
              }}>
                {meta.label}
              </span>
              <span style={{ fontSize: "0.68rem", color: "#475569" }}>
                Priority #{card.priority}
              </span>
              <span style={{ fontSize: "0.68rem", color: "#334155" }}>·</span>
              <span style={{ fontSize: "0.68rem", color: "#475569" }}>
                {card.channel_display_name}
              </span>
            </div>
            <h2 style={{
              margin: 0, fontSize: "1.05rem", fontWeight: "700", color: "#f1f5f9",
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}>
              {card.campaign_name}
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              padding: "0.38rem", borderRadius: "8px",
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              color: "#64748b", cursor: "pointer", flexShrink: 0,
              transition: "background 0.15s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.09)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "1.3rem", display: "flex", flexDirection: "column", gap: "1.4rem" }}>

          {/* 1 — AI Recommendation (most prominent) */}
          <div style={{
            padding: "1.1rem 1.2rem", borderRadius: "14px",
            background: `linear-gradient(135deg, ${meta.bg}, rgba(255,255,255,0.02))`,
            border: `1px solid ${meta.border}`,
            boxShadow: `0 4px 20px ${meta.shadow}`,
          }}>
            <div style={{ fontSize: "0.58rem", fontWeight: "900", color: meta.color, letterSpacing: "0.12em", marginBottom: "0.5rem" }}>
              🤖 AI RECOMMENDATION
            </div>
            <p style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: "600", color: "#f1f5f9", lineHeight: "1.5" }}>
              {card.budget_transfer ? card.budget_transfer.suggestion : (card.top_action || card.reason)}
            </p>
            {impactStr && (
              <div style={{
                display: "inline-flex", alignItems: "center", gap: "0.35rem",
                padding: "0.3rem 0.7rem", borderRadius: "999px",
                backgroundColor: "rgba(0,0,0,0.25)",
                fontSize: "0.8rem", fontWeight: "800", color: meta.color,
              }}>
                {card.impact.type === "savings" ? "💸" : "📈"}
                {card.impact.type === "savings" ? " Save " : " Gain "}{impactStr}
              </div>
            )}
          </div>

          {/* 2 — KFIM + Priority row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.7rem" }}>
            <div style={{
              padding: "0.85rem", borderRadius: "12px",
              backgroundColor: "rgba(255,255,255,0.03)",
              border: `1px solid ${meta.border}`,
            }}>
              <div style={{ fontSize: "0.58rem", color: "#475569", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.3rem" }}>
                KFIM Decision
              </div>
              <div style={{ fontSize: "1.05rem", fontWeight: "800", color: meta.color }}>{meta.label}</div>
              <div style={{ fontSize: "0.7rem", color: "#475569", marginTop: "0.2rem" }}>
                {confidencePct}% model confidence
              </div>
            </div>
            <div style={{
              padding: "0.85rem", borderRadius: "12px",
              backgroundColor: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.07)",
            }}>
              <div style={{ fontSize: "0.58rem", color: "#475569", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.3rem" }}>
                Priority Rank
              </div>
              <div style={{ fontSize: "1.4rem", fontWeight: "900", color: "#f1f5f9", lineHeight: 1 }}>
                #{card.priority}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#475569", marginTop: "0.2rem" }}>
                Most urgent in group
              </div>
            </div>
          </div>

          {/* 3 — KPI chips */}
          <DrawerSection icon={<BarChart2 size={11} />} label="KPI Metrics">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem" }}>
              {kpiChips.map((chip) => (
                <div key={chip.label} style={{
                  padding: "0.65rem 0.6rem", borderRadius: "10px", textAlign: "center",
                  backgroundColor: "rgba(255,255,255,0.03)",
                  border: `1px solid ${
                    chip.isAccent ? meta.border
                    : chip.good === true  ? "rgba(34,197,94,0.22)"
                    : chip.good === false ? "rgba(239,68,68,0.22)"
                    : "rgba(255,255,255,0.06)"
                  }`,
                }}>
                  <div style={{ fontSize: "0.56rem", color: "#475569", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.28rem" }}>
                    {chip.label}
                  </div>
                  <div style={{
                    fontSize: "0.98rem", fontWeight: "800",
                    color: chip.isAccent ? meta.color
                      : chip.good === true  ? "#22C55E"
                      : chip.good === false ? "#EF4444"
                      : "#f1f5f9",
                  }}>
                    {chip.value}
                  </div>
                </div>
              ))}
            </div>
          </DrawerSection>

          {/* Divider */}
          <div style={{ height: "1px", backgroundColor: "rgba(255,255,255,0.05)" }} />

          {/* 4 — Root cause */}
          <DrawerSection icon={<AlertTriangle size={11} />} label="Root Cause Analysis">
            <div style={{
              padding: "0.9rem 1rem", borderRadius: "12px",
              backgroundColor: "rgba(255,255,255,0.02)",
              border: "1px solid rgba(255,255,255,0.06)",
            }}>
              <div style={{ fontSize: "0.8rem", fontWeight: "700", color: "#f1f5f9", marginBottom: card.problem_bullets?.length ? "0.55rem" : 0, lineHeight: "1.4" }}>
                {card.root_cause?.label || "Insufficient data for root cause"}
              </div>
              {card.problem_bullets?.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  {card.problem_bullets.slice(0, 3).map((b, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "0.45rem", fontSize: "0.76rem", color: "#94a3b8", lineHeight: "1.5" }}>
                      <span style={{ color: meta.color, marginTop: "3px", flexShrink: 0 }}>•</span>
                      {b}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DrawerSection>

          {/* 5 — Business impact */}
          <DrawerSection icon={<Activity size={11} />} label="Business Impact">
            <div style={{
              padding: "0.9rem 1rem", borderRadius: "12px",
              background: `linear-gradient(135deg, ${meta.light}, rgba(255,255,255,0.01))`,
              border: `1px solid ${meta.border}`,
            }}>
              {impactStr && (
                <div style={{ fontSize: "1.5rem", fontWeight: "800", color: meta.color, lineHeight: 1, marginBottom: "0.35rem" }}>
                  {impactStr}
                </div>
              )}
              <div style={{ fontSize: "0.77rem", color: "#94a3b8", lineHeight: "1.55" }}>
                {card.impact?.expected_result || card.impact?.basis || "Apply the recommended action to realize this impact."}
              </div>
            </div>
          </DrawerSection>

          {/* Divider */}
          <div style={{ height: "1px", backgroundColor: "rgba(255,255,255,0.05)" }} />

          {/* 6 — XAI evidence */}
          {card.evidence?.length > 0 && (
            <DrawerSection icon={<Eye size={11} />} label="Explainable AI — Triggered Rules">
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginBottom: "0.55rem" }}>
                {card.evidence.map((e, i) => (
                  <div key={i} style={{
                    padding: "0.3rem 0.65rem", borderRadius: "6px",
                    backgroundColor: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.07)",
                    fontSize: "0.72rem",
                  }}>
                    <span style={{ color: "#64748b" }}>{e.metric}: </span>
                    <strong style={{ color: "#e2e8f0" }}>{fmtEvidence(e)}</strong>
                  </div>
                ))}
              </div>
              <p style={{ margin: 0, fontSize: "0.71rem", color: "#64748b", lineHeight: "1.55", fontStyle: "italic" }}>
                {card.reason}
              </p>
            </DrawerSection>
          )}

          {/* 7 — LLM explanation */}
          {card.explanation && (
            <DrawerSection icon={<Brain size={11} />} label="AI Analysis">
              <p style={{
                margin: 0, fontSize: "0.8rem", color: "#94a3b8", lineHeight: "1.7",
                padding: "0.9rem 1rem",
                backgroundColor: "rgba(99,102,241,0.04)",
                border: "1px solid rgba(99,102,241,0.12)",
                borderRadius: "10px",
              }}>
                {card.explanation}
              </p>
            </DrawerSection>
          )}

          {/* 8 — Recommendations list */}
          {card.recommendations?.length > 0 && (
            <DrawerSection icon={<Target size={11} />} label="Recommended Actions">
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                {card.recommendations.slice(0, 3).map((rec, i) => {
                  const text = typeof rec === "string" ? rec : rec.action;
                  return (
                    <div key={i} style={{
                      padding: "0.6rem 0.85rem", borderRadius: "9px",
                      backgroundColor: "rgba(255,255,255,0.02)",
                      border: "1px solid rgba(255,255,255,0.05)",
                      fontSize: "0.77rem", color: "#e2e8f0",
                      display: "flex", alignItems: "flex-start", gap: "0.5rem",
                      lineHeight: "1.5",
                    }}>
                      <ArrowRight size={11} color={meta.color} style={{ marginTop: "3px", flexShrink: 0 }} />
                      {text}
                    </div>
                  );
                })}
              </div>
            </DrawerSection>
          )}

          {/* 9 — Action buttons */}
          <DrawerSection icon={<Zap size={11} />} label="Take Action">
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
              {(ACTION_BUTTONS[card.decision] || []).map((label) => (
                <button
                  key={label}
                  disabled={busy}
                  onClick={() => handleAction(label)}
                  style={{
                    padding: "0.5rem 0.9rem", borderRadius: "8px",
                    border: `1px solid ${meta.border}`,
                    backgroundColor: meta.light,
                    color: meta.color,
                    fontSize: "0.75rem", fontWeight: "600",
                    cursor: busy ? "not-allowed" : "pointer",
                    transition: "background-color 0.15s ease, border-color 0.15s ease",
                    opacity: busy ? 0.6 : 1,
                  }}
                  onMouseEnter={(e) => { if (!busy) { e.currentTarget.style.backgroundColor = meta.bg; e.currentTarget.style.borderColor = meta.color; } }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = meta.light; e.currentTarget.style.borderColor = meta.border; }}
                >
                  {label}
                </button>
              ))}
            </div>
          </DrawerSection>

          {/* Bottom padding */}
          <div style={{ height: "1rem" }} />
        </div>
      </div>

      {/* Dialogs */}
      <Dialog open={dialog === "Edit Campaign"} title="Edit Campaign" onClose={() => setDialog(null)}>
        <input
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          style={{ width: "100%", padding: "0.6rem", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.04)", color: "#f1f5f9", marginBottom: "1rem" }}
        />
        <button className="btn btn-primary" onClick={saveEdit} disabled={busy}>Save</button>
      </Dialog>

      <Dialog open={dialog === "creative"} title="Upload New Creative" onClose={() => setDialog(null)}>
        <p style={{ color: "#94a3b8", fontSize: "0.85rem", marginBottom: "1rem" }}>
          Attach a new ad image for "{card.campaign_name}".
        </p>
        <input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={(e) => uploadCreative(e.target.files[0])} disabled={busy} />
      </Dialog>

      <Dialog open={PLACEHOLDER_DIALOGS.includes(dialog)} title={dialog} onClose={() => setDialog(null)}>
        <p style={{ color: "#cbd5e1", fontSize: "0.85rem", lineHeight: "1.6", marginBottom: "0.75rem" }}>
          {dialog === "Move Budget" || dialog === "Increase Budget" ? card.impact?.basis : card.root_cause?.detail}
        </p>
        <p style={{ color: "#64748b", fontSize: "0.78rem", lineHeight: "1.5", fontStyle: "italic" }}>
          No live ad platform is connected — this is a calculated recommendation to apply manually. Live integrations are Future Work.
        </p>
      </Dialog>
    </>
  );
}

// ── Executive Summary ─────────────────────────────────────────────────────────

function ExecutiveSummary({ brief, onUpload }) {
  const fileRef = useRef(null);
  const decisions = brief.decisions;

  const counts = {
    KILL:    decisions.filter((d) => d.decision === "KILL").length,
    FIX:     decisions.filter((d) => d.decision === "FIX").length,
    INVEST:  decisions.filter((d) => d.decision === "INVEST").length,
    MONITOR: decisions.filter((d) => d.decision === "MONITOR").length,
  };

  const totalSavings = decisions
    .filter((d) => d.decision === "KILL" && d.impact?.type === "savings" && d.impact?.value)
    .reduce((sum, d) => sum + d.impact.value, 0);

  const totalGrowth = decisions
    .filter((d) => d.decision === "INVEST" && d.impact?.value)
    .reduce((sum, d) => sum + d.impact.value, 0);

  const actionableCount = counts.KILL + counts.FIX;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div style={{ marginBottom: "1.75rem" }}>

      {/* Critical alert banner */}
      {counts.KILL > 0 && (
        <div style={{
          marginBottom: "1.1rem",
          padding: "0.7rem 1rem",
          borderRadius: "10px",
          backgroundColor: "rgba(239,68,68,0.07)",
          border: "1px solid rgba(239,68,68,0.22)",
          display: "flex", alignItems: "center", gap: "0.65rem",
          animation: "fadeIn 0.4s ease",
        }}>
          <AlertTriangle size={15} color="#EF4444" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: "0.8rem", color: "#fca5a5", fontWeight: "600" }}>
            <strong style={{ color: "#EF4444" }}>{counts.KILL} campaign{counts.KILL > 1 ? "s" : ""}</strong> require immediate action — active spend is losing money.
          </span>
        </div>
      )}

      {/* Greeting + upload button */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.1rem", flexWrap: "wrap", gap: "0.75rem" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.65rem", fontWeight: "800", letterSpacing: "-0.5px", color: "#f8fafc" }}>
            {greeting} 👋
          </h1>
          <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.83rem", color: "#64748b" }}>
            AI reviewed <strong style={{ color: "#94a3b8" }}>{brief.total_campaigns}</strong> campaigns
            {" · "}
            <strong style={{ color: actionableCount > 0 ? "#EF4444" : "#94a3b8" }}>
              {actionableCount} decision{actionableCount !== 1 ? "s" : ""} need{actionableCount === 1 ? "s" : ""} action
            </strong>
            {" · "}
            {new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
          </p>
        </div>
        <button
          className="btn"
          style={{
            backgroundColor: "rgba(255,255,255,0.04)", color: "#cbd5e1",
            border: "1px solid rgba(255,255,255,0.09)", fontSize: "0.78rem",
            padding: "0.52rem 0.95rem",
          }}
          onClick={() => fileRef.current?.click()}
        >
          <UploadCloud size={13} /> New Dataset
        </button>
        <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: "none" }} onChange={(e) => e.target.files[0] && onUpload(e.target.files[0])} />
      </div>

      {/* Summary tiles */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "0.65rem" }}>
        {[
          { key: "KILL",    label: "KILL",  note: "Critical",   color: "#EF4444", bg: "rgba(239,68,68,0.08)",  border: "rgba(239,68,68,0.18)",  count: counts.KILL },
          { key: "FIX",     label: "FIX",   note: "Fix needed", color: "#F59E0B", bg: "rgba(245,158,11,0.08)", border: "rgba(245,158,11,0.18)", count: counts.FIX },
          { key: "INVEST",  label: "INVEST",   note: "Scaling",    color: "#22C55E", bg: "rgba(34,197,94,0.08)",  border: "rgba(34,197,94,0.18)",  count: counts.INVEST },
          { key: "MONITOR", label: "MONITOR",  note: "Stable",     color: "#38BDF8", bg: "rgba(56,189,248,0.08)", border: "rgba(56,189,248,0.18)", count: counts.MONITOR },
        ].map((item) => (
          <div key={item.key} style={{
            padding: "0.8rem 0.85rem", borderRadius: "12px",
            backgroundColor: item.bg, border: `1px solid ${item.border}`,
            transition: "transform 0.15s ease",
          }}>
            <div style={{ fontSize: "0.56rem", fontWeight: "900", color: item.color, letterSpacing: "0.1em", marginBottom: "0.3rem" }}>
              {item.label}
            </div>
            <div style={{ fontSize: "1.75rem", fontWeight: "900", color: item.color, lineHeight: 1 }}>
              {item.count}
            </div>
            <div style={{ fontSize: "0.62rem", color: "rgba(255,255,255,0.3)", marginTop: "0.22rem" }}>
              {item.note}
            </div>
          </div>
        ))}

        {/* Financial summary tile */}
        {(totalSavings > 0 || totalGrowth > 0) && (
          <div style={{
            padding: "0.8rem 0.85rem", borderRadius: "12px",
            background: "linear-gradient(135deg, rgba(99,102,241,0.1), rgba(99,102,241,0.04))",
            border: "1px solid rgba(99,102,241,0.18)",
          }}>
            {totalSavings > 0 && (
              <>
                <div style={{ fontSize: "0.56rem", fontWeight: "900", color: "#818CF8", letterSpacing: "0.1em", marginBottom: "0.3rem" }}>
                  SAVE/MO
                </div>
                <div style={{ fontSize: "1.2rem", fontWeight: "900", color: "#f87171", lineHeight: 1 }}>
                  $<CountUp value={totalSavings} />
                </div>
              </>
            )}
            {totalGrowth > 0 && (
              <div style={{ marginTop: totalSavings > 0 ? "0.5rem" : 0 }}>
                <div style={{ fontSize: "0.56rem", fontWeight: "900", color: "#818CF8", letterSpacing: "0.1em", marginBottom: "0.2rem" }}>
                  GROW/MO
                </div>
                <div style={{ fontSize: "1rem", fontWeight: "900", color: "#4ade80", lineHeight: 1 }}>
                  +$<CountUp value={totalGrowth} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Processing Screen ─────────────────────────────────────────────────────────

function ProcessingScreen() {
  const [stepIndex, setStepIndex] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setStepIndex((i) => Math.min(i + 1, PROCESSING_STEPS.length - 1)), 750);
    return () => clearInterval(interval);
  }, []);
  return (
    <div className="fade-in" style={{ minHeight: "70vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.75rem" }}>
      <div style={{
        width: "52px", height: "52px", borderRadius: "50%",
        border: "3px solid rgba(99,102,241,0.12)",
        borderTopColor: "#6366F1",
        animation: "spin 1s linear infinite",
      }} />
      <div style={{ textAlign: "center", maxWidth: "320px" }}>
        {PROCESSING_STEPS.map((step, i) => (
          <p key={step} style={{
            margin: "0.3rem 0",
            fontSize: i === stepIndex ? "0.97rem" : "0.79rem",
            fontWeight: i === stepIndex ? "700" : "400",
            color: i < stepIndex ? "#22C55E" : i === stepIndex ? "#f1f5f9" : "transparent",
            opacity: i <= stepIndex ? 1 : 0,
            transition: "all 0.3s ease",
          }}>
            {i < stepIndex ? "✓ " : i === stepIndex ? "⟳ " : ""}{step}
          </p>
        ))}
      </div>
    </div>
  );
}

// ── Empty / Welcome State ─────────────────────────────────────────────────────

function EmptyState({ onFiles, uploadError }) {
  const fileRef = useRef(null);
  return (
    <div className="fade-in" style={{ minHeight: "80vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{
        maxWidth: "420px", width: "100%",
        padding: "3rem 2.5rem", textAlign: "center",
        background: "linear-gradient(160deg, rgba(99,102,241,0.06) 0%, rgba(13,18,30,0.95) 60%)",
        border: "1px solid rgba(99,102,241,0.15)",
        borderRadius: "20px",
        boxShadow: "0 24px 64px rgba(0,0,0,0.4)",
      }}>
        <div style={{
          width: "52px", height: "52px", borderRadius: "14px",
          background: "linear-gradient(135deg, rgba(99,102,241,0.2), rgba(99,102,241,0.08))",
          border: "1px solid rgba(99,102,241,0.2)",
          color: "#818CF8",
          display: "flex", alignItems: "center", justifyContent: "center",
          margin: "0 auto 1.5rem",
        }}>
          <Sparkles size={24} />
        </div>

        <h1 style={{ margin: "0 0 0.25rem 0", fontSize: "1.5rem", fontWeight: "800", color: "#f8fafc" }}>
          AI Marketing Advisor
        </h1>
        <p style={{ margin: "0 0 1rem 0", fontSize: "0.78rem", color: "#4B5563", fontWeight: "600", letterSpacing: "0.06em", textTransform: "uppercase" }}>
          KFIM Decision Framework
        </p>

        <p style={{ margin: "0 0 0.6rem 0", color: "#64748b", fontSize: "0.88rem", lineHeight: "1.65" }}>
          Upload your marketing data. Every campaign is instantly classified:
        </p>

        <div style={{ display: "flex", justifyContent: "center", gap: "0.4rem", marginBottom: "1.75rem", flexWrap: "wrap" }}>
          {[["KILL", "#EF4444", "rgba(239,68,68,0.1)"], ["FIX", "#F59E0B", "rgba(245,158,11,0.1)"], ["INVEST", "#22C55E", "rgba(34,197,94,0.1)"], ["MONITOR", "#38BDF8", "rgba(56,189,248,0.1)"]].map(([label, color, bg]) => (
            <span key={label} style={{
              padding: "0.25rem 0.6rem", borderRadius: "999px",
              fontSize: "0.68rem", fontWeight: "800",
              color, backgroundColor: bg,
              border: `1px solid ${color}44`,
              letterSpacing: "0.06em",
            }}>
              {label}
            </span>
          ))}
        </div>

        {uploadError && (
          <div style={{ marginBottom: "1rem", padding: "0.75rem", borderRadius: "8px", backgroundColor: "rgba(239,68,68,0.1)", border: "1px solid #EF444466", color: "#f87171", fontSize: "0.83rem" }}>
            {uploadError}
          </div>
        )}

        <button
          className="btn btn-primary"
          style={{ padding: "0.88rem 2.2rem", fontSize: "0.92rem", width: "100%" }}
          onClick={() => fileRef.current?.click()}
        >
          <UploadCloud size={16} /> Import Marketing Data
        </button>
        <p style={{ margin: "0.75rem 0 0 0", fontSize: "0.72rem", color: "#374151" }}>
          Accepts .csv · .xlsx · .xls
        </p>
        <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{ display: "none" }} onChange={(e) => e.target.files[0] && onFiles(e.target.files[0])} />
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

function Advisor() {
  const [view, setView] = useState("empty");
  const [brief, setBrief] = useState(null);
  const [uploadError, setUploadError] = useState(null);
  const [toast, setToast] = useState(null);
  const [activeCard, setActiveCard] = useState(null);
  const { setHasDataset } = useDataset();

  const fetchAll = async () => {
    try {
      const briefRes = await fetch(`${API_BASE}/advisor/brief`);
      const briefData = (await briefRes.json()).data;
      const hasCampaigns = briefData.total_campaigns > 0;
      setBrief(briefData);
      setHasDataset(hasCampaigns);
      setView(hasCampaigns ? "ready" : "empty");
    } catch {
      setHasDataset(false);
      setView("empty");
    }
  };

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleUpload = async (file) => {
    setUploadError(null);
    setView("processing");
    const start = Date.now();
    const formData = new FormData();
    formData.append("file", file);

    let ok, detail;
    try {
      const res = await fetch(`${API_BASE}/campaigns/import`, { method: "POST", body: formData });
      const data = await res.json();
      ok = res.ok; detail = data.detail;
    } catch (err) { ok = false; detail = err.message; }

    const elapsed = Date.now() - start;
    const minDuration = PROCESSING_STEPS.length * 750;
    if (elapsed < minDuration) await new Promise((r) => setTimeout(r, minDuration - elapsed));

    if (!ok) { setUploadError(detail || "Upload failed."); setView("empty"); return; }
    await fetchAll();
  };

  if (view === "processing") return <ProcessingScreen />;
  if (view === "empty") return <EmptyState onFiles={handleUpload} uploadError={uploadError} />;

  const byDecision = (key) => brief.decisions.filter((c) => c.decision === key);

  return (
    <div className="fade-in" style={{ padding: "1rem 1.25rem" }}>

      {/* Toast */}
      {toast && (
        <div style={{
          position: "fixed", top: "1.25rem", right: "1.25rem",
          backgroundColor: "#0f172a", border: "1px solid rgba(34,197,94,0.3)",
          borderRadius: "10px", padding: "0.7rem 1rem",
          display: "flex", alignItems: "center", gap: "0.5rem",
          zIndex: 500, boxShadow: "0 16px 48px rgba(0,0,0,0.5)", maxWidth: "310px",
          animation: "fadeIn 0.25s ease",
        }}>
          <CheckCircle2 size={15} color="#22C55E" />
          <span style={{ fontSize: "0.8rem", color: "#e2e8f0" }}>{toast}</span>
        </div>
      )}

      {/* Executive summary */}
      <ExecutiveSummary brief={brief} onUpload={handleUpload} />

      {/* Sections */}
      {SECTIONS.map(({ decision, title, sub }) => {
        const cards = byDecision(decision);
        if (!cards.length) return null;
        const meta = KFIM[decision];
        return (
          <div key={decision} style={{ marginBottom: "2.5rem" }}>
            {/* Section header */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "1rem" }}>
              <div style={{
                width: "7px", height: "7px", borderRadius: "50%",
                backgroundColor: meta.color,
                boxShadow: `0 0 10px ${meta.color}aa`,
                flexShrink: 0,
              }} />
              <div>
                <h2 style={{
                  margin: 0, fontSize: "0.82rem", fontWeight: "800",
                  color: "#f1f5f9", textTransform: "uppercase", letterSpacing: "0.07em",
                  lineHeight: 1,
                }}>
                  {title}
                </h2>
                <p style={{ margin: "0.15rem 0 0 0", fontSize: "0.7rem", color: "#475569" }}>
                  {sub}
                </p>
              </div>
              <div style={{
                marginLeft: "0.25rem",
                fontSize: "0.65rem", padding: "0.12rem 0.5rem", borderRadius: "999px",
                backgroundColor: meta.bg, border: `1px solid ${meta.border}`,
                color: meta.color, fontWeight: "800",
              }}>
                {cards.length}
              </div>
            </div>

            {/* Card grid */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: "0.85rem",
            }}>
              {cards.map((card, i) => (
                <CompactCard
                  key={card.campaign_id}
                  card={card}
                  index={i}
                  onViewDetails={setActiveCard}
                />
              ))}
            </div>
          </div>
        );
      })}

      {/* Detail drawer */}
      {activeCard && (
        <DetailDrawer
          card={activeCard}
          onClose={() => setActiveCard(null)}
          onChanged={() => { fetchAll(); setActiveCard(null); }}
          onNotify={notify}
        />
      )}
    </div>
  );
}

export default Advisor;
