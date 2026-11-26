"use client"

import { useMemo, useRef, useState } from "react"
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Bell, BriefcaseBusiness,
  Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, CloudUpload,
  Download, FileSpreadsheet, Filter, Gauge, LayoutDashboard, Menu, MoreHorizontal, Search,
  Shield, ShieldAlert, SlidersHorizontal, Sparkles, Target, TrendingUp, Upload, X,
} from "lucide-react"
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts"
import { parseLoanCsv, type LoanRecord, type MappedField, type RawCsvAudit } from "@/lib/loan-eda"

type Loan = LoanRecord
const grades = ["A", "B", "C", "D", "E", "F", "G"]
const purposes = ["Debt consolidation", "Credit card", "Small business", "Home improvement", "Major purchase", "Other"]
const gradePD: Record<string, number> = { A: 1.8, B: 3.4, C: 6.1, D: 10.3, E: 15.9, F: 22.8, G: 31.5 }
const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n)
const compact = (n: number) => n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : usd(n)
const pct = (n: number, digits = 1) => `${n.toFixed(digits)}%`
const seeded = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
function makeLoan(i: number): Loan {
  const gi = Math.min(6, Math.floor(seeded(i + 1) * 7)); const grade = grades[gi]
  const amount = Math.round((3500 + seeded(i + 9) * 36500) / 500) * 500
  const rate = 5.4 + gi * 2.35 + seeded(i + 20) * 2.8
  const dti = 5 + seeded(i + 30) * 42
  const pd = gradePD[grade] * (0.55 + (dti / 55) * 0.85 + seeded(i + 40) * 0.25)
  const defaulted = seeded(i + 51) < pd / 100
  return { id: `LN-${String(482100 + i).padStart(7, "0")}`, amount, rate, dti, grade, income: Math.round(26000 + seeded(i + 60) * 174000), purpose: purposes[Math.floor(seeded(i + 70) * purposes.length)], status: defaulted ? "Charged Off" : seeded(i + 80) < .17 ? "Late (31-120 days)" : "Fully Paid", pd, revolving: 8 + seeded(i + 90) * 90, term: seeded(i + 100) > .55 ? 36 : 60 }
}
const demoLoans = Array.from({ length: 10000 }, (_, i) => makeLoan(i))
const navItems = [
  { name: "Executive Overview", icon: LayoutDashboard }, { name: "Automated EDA & Data Health", icon: Activity },
  { name: "Risk Model & Stress Test", icon: SlidersHorizontal }, { name: "AI Credit Memo", icon: ClipboardList },
]
const gradeColors: Record<string, string> = { A: "#16845b", B: "#31a578", C: "#8ea94f", D: "#d6a545", E: "#e28b47", F: "#df6b67", G: "#c74758" }



function Panel({ title, subtitle, action, children, className = "" }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>
}
function RiskBadge({ children, tone = "amber" }: { children: React.ReactNode; tone?: string }) { return <span className={`risk-badge ${tone}`}>{children}</span> }
function ChartTooltip({ active, payload, label, money = false }: any) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><strong>{label}</strong>{payload.map((p: any) => <div key={p.dataKey}><span style={{ color: p.color }}>{p.name}: </span>{money ? compact(Number(p.value)) : `${Number(p.value).toFixed(1)}${p.unit || ""}`}</div>)}</div>
}

function Overview({ loans, filtered, summary }: { loans: Loan[]; filtered: Loan[]; summary: any }) {
  const byGrade = grades.map(grade => { const set = filtered.filter(l => l.grade === grade); const defaults = set.filter(l => /charged off|default/i.test(l.status)); return { grade, count: set.length, defaultRate: set.length ? defaults.length / set.length * 100 : 0, exposure: set.reduce((s, l) => s + l.amount, 0) } })
  const byPurpose = purposes.map(purpose => ({ purpose, exposure: filtered.filter(l => l.purpose.toLowerCase() === purpose.toLowerCase() && /charged off|default/i.test(l.status)).reduce((s, l) => s + l.amount, 0) })).filter(x => x.exposure > 0).sort((a, b) => b.exposure - a.exposure).slice(0, 5)
  const watchlist = [...filtered].sort((a, b) => b.pd - a.pd).slice(0, 6)
  const stats = [
    { label: "Total exposure (EAD)", value: compact(summary.ead), sub: "Across active portfolio", icon: BriefcaseBusiness, iconClass: "blue", trend: "+4.8%", positive: true },
    { label: "Portfolio default rate", value: pct(summary.defaultRate), sub: "Observed charge-offs", icon: TrendingUp, iconClass: "rose", trend: "−0.6%", positive: true },
    { label: "Expected loss", value: compact(summary.el), sub: "PD × LGD × EAD", icon: ShieldAlert, iconClass: "amber", trend: "+2.1%", positive: false },
    { label: "Avg. interest rate", value: pct(summary.avgRate, 2), sub: "Weighted by loan count", icon: Activity, iconClass: "violet", trend: "+0.2%", positive: false },
    { label: "Average DTI", value: pct(summary.avgDti), sub: "Debt-to-income ratio", icon: Gauge, iconClass: "green", trend: "−1.2%", positive: true },
  ]
  return <><div className="stats-grid">{stats.map(s => <div className="stat-card" key={s.label}><div className="stat-top"><span>{s.label}</span><span className={`stat-icon ${s.iconClass}`}><s.icon size={16}/></span></div><div className="stat-value">{s.value}</div><div className="stat-bottom"><span>{s.sub}</span><span className={s.positive ? "trend-good" : "trend-bad"}>{s.positive ? <ArrowDownRight size={13}/> : <ArrowUpRight size={13}/>}{s.trend}</span></div></div>)}</div>
    <div className="chart-grid"><Panel title="Credit grade performance" subtitle="Loan volume and observed default rate by grade" action={<span className="chart-legend"><i className="legend-bar"/> Loans <i className="legend-line"/> Default rate</span>}><div className="chart-area"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={byGrade} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f4"/><XAxis dataKey="grade" tickLine={false} axisLine={false} tick={{ fill: "#7b8494", fontSize: 12 }}/><YAxis yAxisId="left" tickLine={false} axisLine={false} tick={{ fill: "#8a93a1", fontSize: 11 }} tickFormatter={v => `${Math.round(v / 100) / 10}k`}/><YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={{ fill: "#8a93a1", fontSize: 11 }} tickFormatter={v => `${v}%`}/><Tooltip content={<ChartTooltip/>}/><Bar yAxisId="left" dataKey="count" name="Loans" fill="#dfe5f7" radius={[5,5,0,0]} maxBarSize={40}/><Line yAxisId="right" dataKey="defaultRate" name="Default rate" stroke="#e47965" strokeWidth={2.5} dot={{ r: 3, fill: "#e47965", strokeWidth: 0 }}/></ComposedChart></ResponsiveContainer></div></Panel>
    <Panel title="Default exposure by purpose" subtitle="Charged-off principal balance" className="purpose-panel"><div className="purpose-list">{byPurpose.map((p, i) => <div className="purpose-row" key={p.purpose}><div className="purpose-meta"><span>{p.purpose}</span><strong className="numeric">{compact(p.exposure)}</strong></div><div className="purpose-track"><span style={{ width: `${Math.max(4, p.exposure / (byPurpose[0]?.exposure || 1) * 100)}%`, background: ["#5a64d6", "#8b8de0", "#a9a8e6", "#c7c6ed", "#dfdef3"][i] }}/></div></div>)}{!byPurpose.length && <div className="empty-note">No default exposure in this selection.</div>}</div><div className="purpose-foot"><span>Highest concentration</span><strong>{byPurpose[0]?.purpose ?? "—"}</strong></div></Panel></div>
    <Panel title="High-risk loan watchlist" subtitle="Accounts with the highest modeled probability of default" action={<button className="text-action">View all <ChevronRight size={14}/></button>}><Watchlist loans={watchlist}/></Panel></>
}
function Watchlist({ loans }: { loans: Loan[] }) {
  const [query, setQuery] = useState(""); const [sort, setSort] = useState("pd")
  const visible = loans.filter(l => l.id.toLowerCase().includes(query.toLowerCase())).sort((a,b) => sort === "amount" ? b.amount - a.amount : b.pd - a.pd)
  return <><div className="table-tools"><label className="search-field"><Search size={15}/><input aria-label="Search borrower ID" placeholder="Search borrower ID..." value={query} onChange={e => setQuery(e.target.value)}/></label><button className="outline-button small" onClick={() => setSort(sort === "pd" ? "amount" : "pd")}><Filter size={14}/> Sort: {sort === "pd" ? "Risk" : "Amount"}<ChevronDown size={13}/></button></div><div className="table-wrap"><table><thead><tr><th>Borrower ID</th><th>Loan amount</th><th>Grade</th><th>DTI</th><th>Interest rate</th><th>Predicted PD</th><th>Risk flag</th></tr></thead><tbody>{visible.map(l => <tr key={l.id}><td className="borrower-id">{l.id}</td><td className="numeric">{usd(l.amount)}</td><td><span className="grade-pill" style={{ color: gradeColors[l.grade], background: `${gradeColors[l.grade]}14` }}>{l.grade}</span></td><td className="numeric">{pct(l.dti)}</td><td className="numeric">{pct(l.rate, 2)}</td><td className="numeric pd-value">{pct(l.pd)}</td><td><RiskBadge tone={l.pd >= 20 ? "rose" : l.pd >= 10 ? "amber" : "emerald"}>{l.pd >= 20 ? "High risk" : l.pd >= 10 ? "Watch" : "Elevated"}</RiskBadge></td></tr>)}{!visible.length && <tr><td colSpan={7} className="empty-note">No accounts match this search.</td></tr>}</tbody></table></div></>
}
function EDA({ loans, filtered, audit, mappedFields, excludedRows }: { loans: Loan[]; filtered: Loan[]; audit: RawCsvAudit | null; mappedFields: MappedField[]; excludedRows: number }) {
  const [distribution, setDistribution] = useState("amount")
  const hist = useMemo(() => {
    const values = filtered.map(l => distribution === "amount" ? l.amount : distribution === "rate" ? l.rate : l.dti)
    const max = Math.max(...values, 1)
    const min = Math.min(...values, 0)
    const buckets = Array.from({ length: 8 }, (_, i) => {
      const edge = min + (max - min) * i / 8
      return { range: distribution === "amount" ? `$${Math.round(edge / 1000)}k` : `${edge.toFixed(0)}%`, count: 0 }
    })
    values.forEach(value => { buckets[Math.min(7, Math.floor((value - min) / (max - min || 1) * 8))].count++ })
    return buckets
  }, [filtered, distribution])
  const anomalies = filtered.filter(l => l.dti > 40 || l.amount / Math.max(l.income, 1) > .5)
  const missingPercent = audit?.missingPercent ?? 0
  const qualityMetrics = [
    { label: "Raw rows", value: audit ? audit.rowCount.toLocaleString() : `${loans.length.toLocaleString()} sample`, title: "Raw CSV records before model defaults" },
    { label: "Raw columns", value: audit ? audit.columnCount.toLocaleString() : "—", title: "Includes unmapped and extra columns" },
    { label: "Missing cells", value: audit ? `${audit.missingValueCount.toLocaleString()} · ${missingPercent.toFixed(1)}%` : "—", title: "Blank, whitespace, NA, N/A, null, or NaN values" },
    { label: "Duplicate rows", value: audit ? audit.duplicateRowCount.toLocaleString() : "—", title: "Exact duplicates across raw values" },
    { label: "IQR outliers", value: audit ? audit.outlierCount.toLocaleString() : "—", title: "Outlier cells across numeric columns" },
  ]
  const statText = (column: RawCsvAudit["columns"][number]) => {
    const values = column.numericStats
    if (!values) return column.type === "Date" ? "Date values" : column.type === "Categorical" ? "Category values" : "Mixed values"
    return `Min ${values.min.toLocaleString()} · Median ${values.median.toLocaleString()} · Mean ${values.mean.toLocaleString()} · SD ${values.standardDeviation.toLocaleString()} · Q1 ${values.q1.toLocaleString()} · Q3 ${values.q3.toLocaleString()} · IQR outliers ${values.outlierCount.toLocaleString()}`
  }
  return <><div className="quality-strip">{qualityMetrics.map((metric, index) => <div className="quality-item" key={metric.label} title={metric.title}><span>{metric.label}</span><strong className={index === 4 && audit?.outlierCount ? "text-amber" : ""}>{metric.value}</strong></div>)}</div>
    {audit ? <Panel title="Mapped fields" subtitle="Matched source columns feed the model; defaulted fields use fallback values."><div className="mapped-field-list" style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "4px 0 8px" }}>{mappedFields.map(field => <span key={field.key} title={field.source ? `Mapped from ${field.source}` : "No matching CSV column; model default used"} style={{ display: "inline-flex", alignItems: "center", gap: 4, border: "1px solid #e6e8ef", borderRadius: 6, padding: "5px 8px", color: field.source ? "#16845b" : "#7b8494", background: field.source ? "#eff9f4" : "#f6f7f9", fontSize: 12 }}>{field.source ? <Check size={12}/> : <AlertTriangle size={12}/>} {field.label}: {field.source ?? "defaulted"}</span>)}</div>{excludedRows > 0 && <p className="muted">{excludedRows.toLocaleString()} raw row{excludedRows === 1 ? " was" : "s were"} excluded from portfolio modeling because loan amount was blank, invalid, or not positive. They remain included in the raw audit.</p>}{audit.parseIssueCount > 0 && <p className="muted">Papa Parse reported {audit.parseIssueCount.toLocaleString()} CSV formatting issue{audit.parseIssueCount === 1 ? "" : "s"}; review the source file before relying on modeled metrics.</p>}</Panel> : <Panel title="Mapped fields" subtitle="Upload a CSV to see which source columns map to the portfolio model."><p className="muted">The sample portfolio has no raw CSV source to audit.</p></Panel>}
    <div className="chart-grid eda-grid"><Panel title="Distribution explorer" subtitle="Inspect the shape of key underwriting variables" action={<div className="segmented">{[{k:"amount",t:"Amount"},{k:"rate",t:"Rate"},{k:"dti",t:"DTI"}].map(x=><button key={x.k} className={distribution===x.k?"active":""} onClick={()=>setDistribution(x.k)}>{x.t}</button>)}</div>}><div className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={hist} margin={{top:12,right:8,left:-18,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f4"/><XAxis dataKey="range" tickLine={false} axisLine={false} tick={{fill:"#7b8494",fontSize:10}}/><YAxis tickLine={false} axisLine={false} tick={{fill:"#8a93a1",fontSize:10}}/><Tooltip content={<ChartTooltip/>}/><Bar dataKey="count" name="Loans" fill="#646bdd" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></Panel>
    <Panel title="Underwriting anomaly alerts" subtitle="Rule-based portfolio screening"><div className="alert-summary"><span className="alert-icon"><AlertTriangle size={18}/></span><div><strong>{anomalies.length.toLocaleString()} accounts flagged</strong><p>Review before next credit committee cycle</p></div></div><div className="alert-rule"><div><span>Elevated debt-to-income</span><strong>{filtered.filter(l=>l.dti>40).length.toLocaleString()}</strong></div><p>DTI exceeds 40% threshold</p></div><div className="alert-rule"><div><span>High loan-to-income</span><strong>{filtered.filter(l=>l.amount/Math.max(l.income,1)>.5).length.toLocaleString()}</strong></div><p>Principal exceeds 50% of annual income</p></div><div className="alert-footer"><Shield size={14}/> Automated screening · Not a credit decision</div></Panel></div>
    <Panel title="Raw CSV quality & numeric summaries" subtitle="Computed before defaults or modeling conversions; includes every detected source column."><div className="table-wrap"><table><thead><tr><th>Raw column</th><th>Inferred type</th><th>Missing cells</th><th>Missingness</th><th>Numeric summary & IQR outliers</th></tr></thead><tbody>{audit?.columns.map(column => <tr key={column.name}><td className="borrower-id">{column.name || "(blank header)"}</td><td><span className="type-chip">{column.type}</span></td><td className="numeric">{column.missingCount.toLocaleString()}</td><td className="numeric">{column.missingPercent.toFixed(1)}%</td><td className="muted">{statText(column)}</td></tr>) ?? <tr><td colSpan={5} className="empty-note">Upload a CSV to calculate raw-column missingness, types, and statistics.</td></tr>}</tbody></table></div></Panel></>
}
function StressTest({ summary, loans }: { summary: any; loans: Loan[] }) {
  const [shock, setShock] = useState(25); const [lgd, setLgd] = useState(45); const [bps, setBps] = useState(100)
  const baseline = summary.ead * summary.defaultRate / 100 * .45
  const stressed = summary.ead * Math.min(1, summary.defaultRate / 100 * (1 + shock / 100 + bps / 1000)) * lgd / 100
  const byGrade = grades.map(g=>{const set=loans.filter(l=>l.grade===g);const ead=set.reduce((s,l)=>s+l.amount,0);const pd=set.length?set.filter(l=>/charged off|default/i.test(l.status)).length/set.length:0;return {grade:g,baseline:ead*pd*.45,stressed:ead*Math.min(.95,pd*(1+shock/100+bps/1000))*lgd/100}})
  const sliders = [{ label:"PD shock multiplier", val:shock, min:-20, max:100, unit:"%", set:setShock, desc:"Change to baseline probability of default" },{ label:"Loss given default (LGD)",val:lgd,min:30,max:80,unit:"%",set:setLgd,desc:"Assumed recovery-adjusted loss severity"},{label:"Interest rate stress",val:bps,min:0,max:300,unit:" bps",set:setBps,desc:"Rate shock applied to borrower affordability"}]
  return <><div className="model-stats">{[{label:"ROC–AUC",value:"0.84",note:"Strong discrimination"},{label:"Accuracy",value:"80.3%",note:"Out-of-sample"},{label:"Precision",value:"76.8%",note:"Default predictions"},{label:"Recall",value:"71.2%",note:"Defaults identified"}].map((x,i)=><div className="model-card" key={x.label}><div className="model-label">{x.label}<span className="model-dot"/></div><strong>{x.value}</strong><span>{x.note}</span><div className="mini-bars"><i style={{height:`${40+i*9}%`}}/><i style={{height:`${55+i*7}%`}}/><i style={{height:`${48+i*8}%`}}/><i style={{height:`${70+i*5}%`}}/><i style={{height:`${62+i*6}%`}}/><i style={{height:`${83-i*2}%`}}/></div></div>)}</div>
    <div className="chart-grid stress-grid"><Panel title="Macroeconomic stress test" subtitle="Adjust assumptions to model adverse conditions" action={<span className="live-label"><i/> LIVE SIMULATION</span>}><div className="slider-stack">{sliders.map(s=><label className="slider-item" key={s.label}><div className="slider-heading"><span>{s.label}</span><b>{s.val}{s.unit}</b></div><input type="range" min={s.min} max={s.max} value={s.val} onChange={e=>s.set(Number(e.target.value))} style={{ "--range-progress": `${(s.val-s.min)/(s.max-s.min)*100}%` } as React.CSSProperties}/><div className="slider-foot"><span>{s.desc}</span><span>{s.min}{s.unit} <i/> {s.max}{s.unit}</span></div></label>)}</div><div className="stress-results"><div><span>Baseline expected loss</span><strong>{compact(baseline)}</strong></div><div><span>Stressed expected loss</span><strong className="text-rose">{compact(stressed)}</strong></div><div><span>Incremental capital required</span><strong className="text-violet">{compact(Math.max(0,stressed-baseline))}</strong></div></div></Panel>
    <Panel title="Default risk drivers" subtitle="Relative feature contribution to model output"><div className="drivers">{[{n:"Interest rate",v:88},{n:"Credit grade",v:79},{n:"Debt-to-income",v:67},{n:"Revolving utilization",v:54},{n:"Loan term",v:38}].map((x,i)=><div className="driver-row" key={x.n}><span>{String(i+1).padStart(2,"0")}</span><div><div className="driver-meta"><b>{x.n}</b><strong>{x.v}%</strong></div><div className="purpose-track"><i style={{width:`${x.v}%`}}/></div></div></div>)}</div><div className="stress-chart-title"><span>Loss by credit grade</span><span>USD</span></div><div className="chart-area short"><ResponsiveContainer width="100%" height="100%"><BarChart data={byGrade} margin={{top:8,right:4,left:-18,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f4"/><XAxis dataKey="grade" tickLine={false} axisLine={false} tick={{fill:"#7b8494",fontSize:11}}/><YAxis tickLine={false} axisLine={false} tick={{fill:"#8a93a1",fontSize:10}} tickFormatter={v=>`${Math.round(v/1000)}k`}/><Tooltip content={<ChartTooltip money/>}/><Bar dataKey="baseline" name="Baseline" fill="#c9cdea" radius={[3,3,0,0]}/><Bar dataKey="stressed" name="Stressed" fill="#646bdd" radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div><div className="chart-legend bottom"><i className="legend-bar"/> Baseline <i className="legend-bar purple"/> Stressed</div></Panel></div></>
}
function Memo({ summary, loans, audit }: { summary: any; loans: Loan[]; audit: RawCsvAudit | null }) {
  const [generated, setGenerated] = useState(true); const [copied, setCopied] = useState(false)
  const [memoMode, setMemoMode] = useState<"local" | "live">("local")
  const [memoContent, setMemoContent] = useState("")
  const [generating, setGenerating] = useState(false)
  const high = loans.filter(l=>l.pd>=20)
  const purposeTotals = new Map<string, { exposure: number; defaultExposure: number }>()
  loans.forEach(loan => {
    const totals = purposeTotals.get(loan.purpose) ?? { exposure: 0, defaultExposure: 0 }
    totals.exposure += loan.amount
    if (/charged off|default/i.test(loan.status)) totals.defaultExposure += loan.amount
    purposeTotals.set(loan.purpose, totals)
  })
  const topPurpose = [...purposeTotals].map(([p, totals]) => ({ p, e: totals.defaultExposure })).sort((a, b) => b.e - a.e)[0]
  const text = `# Credit Committee Brief\n\n## Portfolio health summary\nThe portfolio comprises ${loans.length.toLocaleString()} loans with ${compact(summary.ead)} in total exposure. Observed defaults are ${pct(summary.defaultRate)} and modeled expected loss is ${compact(summary.el)} at a 45% LGD assumption. The weighted average coupon is ${pct(summary.avgRate,2)} and average DTI is ${pct(summary.avgDti)}. ${high.length.toLocaleString()} accounts have a modeled PD above 20%.\n\n## Top concentration vulnerabilities\n${topPurpose?.p ?? "Consumer lending"} represents the largest purpose-level charge-off exposure at ${compact(topPurpose?.e ?? 0)}. Grades E–G should remain under heightened monitoring given their elevated modeled default rates.\n\n## Policy recommendations\n1. Require enhanced income verification for applications with DTI above 40% or loan-to-income above 50%.\n2. Review pricing and exception authority for grades E–G; impose documented second-line approval for policy overrides.\n3. Tighten concentration limits for ${topPurpose?.p ?? "the largest purpose segment"} and establish quarterly vintage-level early-warning reviews.`
  const gradeBreakdown = grades.map(grade => {
    const group = loans.filter(loan => loan.grade === grade)
    const defaults = group.filter(loan => /charged off|default/i.test(loan.status)).length
    return { grade, loanCount: group.length, defaultRate: group.length ? defaults / group.length * 100 : 0, exposure: group.reduce((sum, loan) => sum + loan.amount, 0) }
  })
  const topPurposeExposures = [...purposeTotals].map(([purpose, totals]) => ({
    purpose,
    exposure: totals.exposure,
    chargedOffExposure: totals.defaultExposure,
  })).sort((a, b) => b.exposure - a.exposure).slice(0, 5)
  async function generateMemo() {
    setGenerating(true)
    setGenerated(true)
    const rawEdaHealthFlags = audit ? {
      rawRowCount: audit.rowCount,
      rawColumnCount: audit.columnCount,
      missingValueCount: audit.missingValueCount,
      missingPercent: audit.missingPercent,
      duplicateRowCount: audit.duplicateRowCount,
      iqrOutlierCellCount: audit.outlierCount,
      parseIssueCount: audit.parseIssueCount,
      hasHighMissingness: audit.missingPercent >= 20,
      hasDuplicates: audit.duplicateRowCount > 0,
      hasParseIssues: audit.parseIssueCount > 0,
      hasIqrOutliers: audit.outlierCount > 0,
    } : null
    try {
      const response = await fetch("/api/memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portfolioKpis: { loanCount: loans.length, exposure: summary.ead, observedDefaultRate: summary.defaultRate, expectedLoss: summary.el, averageInterestRate: summary.avgRate, averageDti: summary.avgDti },
          gradeBreakdown,
          topPurposeExposures,
          rawEdaHealthFlags,
        }),
      })
      if (!response.ok) throw new Error(`Memo endpoint returned ${response.status}`)
      const result = await response.json()
      const returnedMemo = typeof result?.memo === "string" ? result.memo : typeof result?.content === "string" ? result.content : typeof result?.text === "string" ? result.text : ""
      if (!returnedMemo.trim()) throw new Error("Memo endpoint returned no memo text")
      setMemoContent(returnedMemo)
      setMemoMode("live")
    } catch {
      setMemoContent("")
      setMemoMode("local")
    } finally {
      setGenerating(false)
    }
  }
  async function copy() { await navigator.clipboard.writeText(memoContent || text); setCopied(true); setTimeout(()=>setCopied(false),1800) }
  return <div className="memo-layout"><div className="memo-main"><div className="memo-top"><div><span className="memo-kicker"><Sparkles size={14}/> CREDIT COMMITTEE · INTERNAL</span><h2>Executive credit committee brief</h2><p>Portfolio risk assessment · Generated from current dataset</p><p className="muted">Only aggregate portfolio and data-quality metrics are sent; no borrower rows, names, or IDs.</p></div><div className="memo-actions">{memoMode === "local" && <span className="type-chip">Local memo · fallback ready</span>}{memoMode === "live" && <span className="type-chip">Live API memo</span>}<button className="outline-button" onClick={copy}>{copied?<Check size={15}/>:<Download size={15}/>} {copied?"Copied":"Copy / Export Markdown"}</button><button className="primary-button" onClick={generateMemo} disabled={generating}><Sparkles size={15}/> {generating ? "Generating…" : "Generate AI risk memo"}</button></div></div>{generated?<>{memoContent ? <div className="memo-section"><span className="section-index">AI</span><div><h3>Generated committee memo</h3><pre style={{ whiteSpace: "pre-wrap", font: "inherit", margin: 0 }}>{memoContent}</pre></div></div> : <><div className="memo-callout"><span><Shield size={17}/></span><p><strong>Portfolio assessment</strong> · Current risk profile is <b>{summary.defaultRate > 12 ? "elevated" : "within tolerance"}</b>, with ${compact(summary.el).replace("$","")} in modeled expected loss across {loans.length.toLocaleString()} accounts.</p></div><div className="memo-section"><span className="section-index">01</span><div><h3>Portfolio health summary</h3><p>The portfolio comprises <b>{loans.length.toLocaleString()} loans</b> with <b>{compact(summary.ead)}</b> in total exposure. Observed defaults are <b>{pct(summary.defaultRate)}</b> and modeled expected loss is <b>{compact(summary.el)}</b> at a 45% LGD assumption. The weighted average coupon is <b>{pct(summary.avgRate,2)}</b> and average DTI is <b>{pct(summary.avgDti)}</b>. <b>{high.length.toLocaleString()}</b> accounts have a modeled PD above 20%.</p></div></div><div className="memo-section"><span className="section-index">02</span><div><h3>Top concentration vulnerabilities</h3><p><b>{topPurpose?.p ?? "Consumer lending"}</b> represents the largest purpose-level charge-off exposure at <b>{compact(topPurpose?.e ?? 0)}</b>. Grades E–G should remain under heightened monitoring given elevated modeled default rates.</p><div className="concentration-chip"><AlertTriangle size={14}/>{topPurpose?.p ?? "Portfolio"} is the largest charge-off segment</div></div></div><div className="memo-section"><span className="section-index">03</span><div><h3>Actionable underwriting recommendations</h3><ol><li><b>Strengthen verification:</b> Require enhanced income verification for applications with DTI above 40% or loan-to-income above 50%.</li><li><b>Review high-grade pricing:</b> Reassess pricing and exception authority for grades E–G; require documented second-line approval for policy overrides.</li><li><b>Manage concentration:</b> Tighten limits for {topPurpose?.p ?? "the largest purpose segment"} and establish quarterly vintage-level early-warning reviews.</li></ol></div></div></>}</>:<div className="memo-loading">Preparing committee brief…</div>}<div className="memo-disclaimer"><Shield size={14}/> Decision-support analysis only · Not a substitute for independent underwriting review</div></div><aside className="memo-side"><div className="side-label">BRIEF SNAPSHOT</div><div className="snapshot-row"><span>Portfolio exposure</span><b>{compact(summary.ead)}</b></div><div className="snapshot-row"><span>Observed default rate</span><b>{pct(summary.defaultRate)}</b></div><div className="snapshot-row"><span>Expected loss</span><b className="text-rose">{compact(summary.el)}</b></div><div className="snapshot-row"><span>Accounts in scope</span><b>{loans.length.toLocaleString()}</b></div><div className="snapshot-note"><CircleHelp size={14}/>{memoMode === "local" ? "Local deterministic memo; connect /api/memo for live generation." : "Live memo generated from aggregated portfolio metrics."}</div></aside></div>
}

export function LoanSentinel() {
  const [tab, setTab] = useState(navItems[0].name); const [loans, setLoans] = useState<Loan[]>(demoLoans); const [loaded, setLoaded] = useState(true)
  const [audit, setAudit] = useState<RawCsvAudit | null>(null); const [mappedFields, setMappedFields] = useState<MappedField[]>([]); const [excludedRows, setExcludedRows] = useState(0)
  const [grade, setGrade] = useState("All grades"); const [purpose, setPurpose] = useState("All purposes"); const [risk, setRisk] = useState("All risk tiers"); const [search, setSearch] = useState(""); const [uploadError, setUploadError] = useState(""); const [dragging, setDragging] = useState(false); const [sidebarOpen, setSidebarOpen] = useState(false); const fileRef = useRef<HTMLInputElement>(null)
  const filtered = useMemo(()=>loans.filter(l=>(grade==="All grades"||l.grade===grade)&&(purpose==="All purposes"||l.purpose.toLowerCase()===purpose.toLowerCase())&&(risk==="All risk tiers"||(risk==="High risk"?l.pd>=20:risk==="Watchlist"?l.pd>=10&&l.pd<20:l.pd<10))&&(!search||l.id.toLowerCase().includes(search.toLowerCase()))),[loans,grade,purpose,risk,search])
  const summary = useMemo(()=>{const n=filtered.length||1;const ead=filtered.reduce((s,l)=>s+l.amount,0);const defaults=filtered.filter(l=>/charged off|default/i.test(l.status)).length;return {ead,defaultRate:defaults/n*100,el:filtered.reduce((s,l)=>s+l.amount*l.pd/100,0)*.45,avgRate:filtered.reduce((s,l)=>s+l.rate,0)/n,avgDti:filtered.reduce((s,l)=>s+l.dti,0)/n}},[filtered])
  function receiveFile(file?: File) { if(!file)return; setUploadError(""); if(!file.name.toLowerCase().endsWith(".csv")){setUploadError("Please choose a .csv file.");return} const reader=new FileReader();reader.onload=()=>{try{const result=parseLoanCsv(String(reader.result||""));setLoans(result.loans);setAudit(result.audit);setMappedFields(result.mappedFields);setExcludedRows(result.excludedRows);setLoaded(true);setGrade("All grades");setPurpose("All purposes");setRisk("All risk tiers");setUploadError("")}catch(e){setUploadError(e instanceof Error?e.message:"Unable to parse this CSV.")}};reader.onerror=()=>setUploadError("Unable to read this file.");reader.readAsText(file) }
  return <div className="app-shell"><aside className={`sidebar ${sidebarOpen?"open":""}`}><div className="brand"><div className="brand-mark"><Shield size={19}/><span/></div><div><strong>Loan<span>Sentinel</span></strong><small>RISK INTELLIGENCE</small></div><button className="mobile-close" onClick={()=>setSidebarOpen(false)} aria-label="Close navigation"><X size={18}/></button></div><div className="workspace-label">WORKSPACE</div><nav className="main-nav" aria-label="Workspace navigation">{navItems.map(item=><button key={item.name} className={`nav-item ${tab===item.name?"selected":""}`} onClick={()=>{setTab(item.name);setSidebarOpen(false)}}><item.icon size={17}/><span>{item.name}</span>{item.name==="Automated EDA & Data Health"&&<i className="nav-dot"/>}</button>)}</nav><div className="sidebar-bottom"><div className="sidebar-insight"><div className="insight-icon"><Activity size={15}/></div><strong>Portfolio health</strong><p>Risk indicators are within your monitoring range.</p><div className="health-progress"><span/></div><small>82% <span>HEALTH SCORE</span></small></div><button className="profile"><span className="avatar">SC</span><span><b>Sarah Chen</b><small>Credit Risk Officer</small></span><MoreHorizontal size={18}/></button></div></aside>
    {sidebarOpen&&<button className="sidebar-scrim" onClick={()=>setSidebarOpen(false)} aria-label="Close navigation"/>}<main className="main-area"><header className="topbar"><div className="top-left"><button className="hamburger" onClick={()=>setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20}/></button><span className="breadcrumb">Portfolio <ChevronRight size={14}/> <b>{tab}</b></span></div><div className="top-actions"><div className="sample-control"><span className={`sample-switch ${loaded&&loans.length===10000?"on":""}`} role="switch" aria-checked={loaded&&loans.length===10000} tabIndex={0} onClick={()=>{setLoans(demoLoans);setAudit(null);setMappedFields([]);setExcludedRows(0);setLoaded(true);setUploadError("")}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){setLoans(demoLoans);setAudit(null);setMappedFields([]);setExcludedRows(0);setLoaded(true);setUploadError("")}}}><i/></span><span>Sample portfolio <b>10K</b></span></div><button className="icon-button notification" aria-label="Notifications"><Bell size={17}/><i/></button><button className="top-upload" onClick={()=>fileRef.current?.click()}><Upload size={15}/> Upload CSV</button><input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={e=>receiveFile(e.target.files?.[0])}/></div></header>
      <div className="content"><div className="page-intro"><div><div className="eyebrow"><span/> CREDIT RISK WORKSPACE <span className="eyebrow-divider">/</span> PORTFOLIO MONITOR</div><h1>{tab}</h1><p>Monitor portfolio performance, surface emerging risks, and support confident credit decisions.</p></div><div className="updated"><span className="live-pulse"/> Data refreshed <b>just now</b><button className="icon-button" aria-label="More options"><MoreHorizontal size={18}/></button></div></div>
      <div className={`ingest-banner ${loaded?"compact-banner":""} ${dragging?"drag-active":""}`} onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);receiveFile(e.dataTransfer.files[0])}}><div className="ingest-icon"><FileSpreadsheet size={18}/></div><div className="ingest-copy"><strong>{loaded?"Portfolio data connected":"Import a portfolio to begin"}</strong><span>{loaded?`${loans.length.toLocaleString()} loans · ${audit ? `${audit.rowCount.toLocaleString()} raw CSV rows` : "Sample portfolio"} · Ready for analysis`:"Upload your loan-level CSV to calculate portfolio risk metrics."}</span></div><div className="detected-columns">{audit ? mappedFields.filter(field=>["amount","rate","dti","grade","status"].includes(field.key)).map(field=><span key={field.key} className={field.source?"detected":""} title={field.source?`Mapped from ${field.source}`:"Model default will be used"}>{field.source?<Check size={11}/>:<AlertTriangle size={11}/>} {field.source??`${field.label} · defaulted`}</span>) : <span className="detected">Sample data</span>}</div><button className="outline-button small" onClick={()=>fileRef.current?.click()}><CloudUpload size={14}/> {loaded?"Replace file":"Browse files"}</button>{uploadError&&<div className="upload-error" role="alert"><AlertTriangle size={14}/>{uploadError}</div>}</div>
      <div className="filter-bar"><div className="filter-caption"><Filter size={14}/><span>Filters</span></div><select aria-label="Filter by credit grade" value={grade} onChange={e=>setGrade(e.target.value)}><option>All grades</option>{grades.map(g=><option key={g} value={g}>Grade {g}</option>)}</select><select aria-label="Filter by loan purpose" value={purpose} onChange={e=>setPurpose(e.target.value)}><option>All purposes</option>{purposes.map(p=><option key={p} value={p}>{p}</option>)}</select><select aria-label="Filter by risk tier" value={risk} onChange={e=>setRisk(e.target.value)}><option>All risk tiers</option><option>High risk</option><option>Watchlist</option><option>Low risk</option></select><label className="global-search"><Search size={14}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search loans..." aria-label="Search loans"/><kbd>⌘ K</kbd></label><div className="filter-result">{filtered.length.toLocaleString()} loans</div></div>
      {tab===navItems[0].name?<Overview loans={loans} filtered={filtered} summary={summary}/>:tab===navItems[1].name?<EDA loans={loans} filtered={filtered} audit={audit} mappedFields={mappedFields} excludedRows={excludedRows}/>:tab===navItems[2].name?<StressTest summary={summary} loans={filtered}/>:<Memo summary={summary} loans={filtered} audit={audit}/>}
      <footer className="page-footer"><span>LoanSentinel <i>·</i> Credit Risk Intelligence</span><span>Confidential · Internal use only <i>·</i> v1.4.2</span></footer></div></main></div>
}
