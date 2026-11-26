import Papa from "papaparse"
import * as stats from "simple-statistics"

export type LoanRecord = {
  id: string
  amount: number
  rate: number
  dti: number
  grade: string
  income: number
  purpose: string
  status: string
  pd: number
  revolving: number
  term: number
}

export type ColumnAudit = {
  name: string
  type: "Numeric" | "Categorical" | "Currency/Percent" | "Date" | "Mixed"
  missingCount: number
  missingPercent: number
  numericStats?: {
    min: number
    median: number
    mean: number
    standardDeviation: number
    q1: number
    q3: number
    iqr: number
    outlierCount: number
  }
}

export type RawCsvAudit = {
  rowCount: number
  columnCount: number
  missingValueCount: number
  missingPercent: number
  duplicateRowCount: number
  parseIssueCount: number
  outlierCount: number
  columns: ColumnAudit[]
}

export type MappedField = {
  key: string
  label: string
  source: string | null
}

export type ParsedLoanPortfolio = {
  loans: LoanRecord[]
  audit: RawCsvAudit
  mappedFields: MappedField[]
  excludedRows: number
}

type RawRecord = Record<string, string | string[] | undefined>

const gradePD: Record<string, number> = { A: 1.8, B: 3.4, C: 6.1, D: 10.3, E: 15.9, F: 22.8, G: 31.5 }
const grades = new Set(Object.keys(gradePD))
const missingTokens = new Set(["", "na", "n/a", "null", "nan"])

const fieldSpecs = [
  { key: "amount", label: "Loan amount", aliases: ["loan_amnt", "loan_amount", "amount", "funded_amnt", "principal"] },
  { key: "rate", label: "Interest rate", aliases: ["int_rate", "interest_rate", "rate", "apr"] },
  { key: "dti", label: "Debt-to-income", aliases: ["dti", "debt_to_income", "debt_income_ratio"] },
  { key: "grade", label: "Credit grade", aliases: ["grade", "risk_grade", "credit_grade", "risk_rating"] },
  { key: "income", label: "Annual income", aliases: ["annual_inc", "annual_income", "income", "yearly_income"] },
  { key: "purpose", label: "Loan purpose", aliases: ["purpose", "loan_purpose", "loan_reason"] },
  { key: "status", label: "Loan status / default", aliases: ["loan_status", "status", "default", "is_default"] },
  { key: "id", label: "Loan / borrower ID", aliases: ["id", "loan_id", "member_id", "borrower_id", "account_id"] },
  { key: "revolving", label: "Revolving utilization", aliases: ["revol_util", "revolving_utilization", "utilization"] },
  { key: "term", label: "Loan term", aliases: ["term", "loan_term", "term_months"] },
] as const

function normalizeHeader(value: string) {
  return value.replace(/^\ufeff/, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")
}

function isMissing(value: unknown) {
  return value === undefined || value === null || (typeof value === "string" && missingTokens.has(value.trim().toLowerCase()))
}

function numericValue(value: unknown): number | null {
  if (typeof value !== "string" || isMissing(value)) return null
  let normalized = value.trim().replace(/\(([^)]+)\)/g, "-$1").replace(/[$,%\s,]/g, "").replace(/(?:months?|years?)$/i, "")
  if (!normalized) return null
  const number = Number(normalized)
  return Number.isFinite(number) ? number : null
}

function inferType(name: string, values: string[]): ColumnAudit["type"] {
  if (!values.length) return "Categorical"
  const booleanTokens = new Set(["0", "1", "0.0", "1.0", "true", "false", "yes", "no", "y", "n"])
  if (values.every(value => booleanTokens.has(value.trim().toLowerCase()))) return "Categorical"
  const parsedNumbers = values.map(numericValue)
  const numericCount = parsedNumbers.filter(value => value !== null).length
  const dateCount = values.filter(value => /[-/:T]/.test(value) && Number.isFinite(Date.parse(value))).length
  if (dateCount === values.length && !numericCount) return "Date"
  if (numericCount === values.length) {
    return values.some(value => /[$%]/.test(value)) ? "Currency/Percent" : "Numeric"
  }
  if (numericCount > 0) return "Mixed"
  if (/date|_at$|_on$|timestamp/i.test(name) && dateCount === values.length) return "Date"
  return "Categorical"
}

function auditRawRows(fields: string[], rows: RawRecord[], extraColumnCount: number, parseIssueCount: number): RawCsvAudit {
  const columnNames = [...fields, ...Array.from({ length: extraColumnCount }, (_, index) => `Extra column ${index + 1}`)]
  const valuesFor = (row: RawRecord, index: number) => {
    if (index < fields.length) {
      const value = row[fields[index]]
      return typeof value === "string" ? value : ""
    }
    const extra = row.__parsed_extra
    return Array.isArray(extra) && typeof extra[index - fields.length] === "string" ? extra[index - fields.length] as string : ""
  }
  const columns = columnNames.map((name, index): ColumnAudit => {
    const values = rows.map(row => valuesFor(row, index))
    const present = values.filter(value => !isMissing(value))
    const missingCount = rows.length - present.length
    const type = inferType(name, present)
    const numeric = present.map(numericValue).filter((value): value is number => value !== null)
    let numericStats: ColumnAudit["numericStats"]
    if ((type === "Numeric" || type === "Currency/Percent") && numeric.length) {
      const min = stats.min(numeric)
      const maxValues = numeric
      const median = stats.median(numeric)
      const mean = stats.mean(numeric)
      const standardDeviation = stats.standardDeviation(numeric)
      const q1 = stats.quantile(numeric, 0.25)
      const q3 = stats.quantile(numeric, 0.75)
      const iqr = q3 - q1
      const lower = q1 - 1.5 * iqr
      const upper = q3 + 1.5 * iqr
      numericStats = { min, median, mean, standardDeviation, q1, q3, iqr, outlierCount: maxValues.filter(value => value < lower || value > upper).length }
    }
    return { name, type, missingCount, missingPercent: rows.length ? missingCount / rows.length * 100 : 0, numericStats }
  })
  const signatures = rows.map(row => JSON.stringify(columnNames.map((_, index) => valuesFor(row, index))))
  const duplicateRowCount = signatures.length - new Set(signatures).size
  const missingValueCount = columns.reduce((total, column) => total + column.missingCount, 0)
  const outlierCount = columns.reduce((total, column) => total + (column.numericStats?.outlierCount ?? 0), 0)
  const totalCells = rows.length * columnNames.length
  return {
    rowCount: rows.length,
    columnCount: columnNames.length,
    missingValueCount,
    missingPercent: totalCells ? missingValueCount / totalCells * 100 : 0,
    duplicateRowCount,
    parseIssueCount,
    outlierCount,
    columns,
  }
}

function modelLoans(rows: RawRecord[], mappedFields: MappedField[]): { loans: LoanRecord[]; excludedRows: number } {
  const sourceByKey = new Map(mappedFields.map(field => [field.key, field.source]))
  const get = (row: RawRecord, key: string) => {
    const source = sourceByKey.get(key)
    const value = source ? row[source] : undefined
    return typeof value === "string" ? value.trim() : ""
  }
  const valueOr = (row: RawRecord, key: string, fallback: number) => numericValue(get(row, key)) ?? fallback
  let excludedRows = 0
  const loans = rows.flatMap((row, index) => {
    const amount = numericValue(get(row, "amount"))
    if (amount === null || amount <= 0) {
      excludedRows++
      return []
    }
    const rawGrade = get(row, "grade").toUpperCase().charAt(0)
    const grade = grades.has(rawGrade) ? rawGrade : "C"
    const rawStatus = get(row, "status")
    const statusSource = sourceByKey.get("status")
    const statusHeader = statusSource ? normalizeHeader(statusSource) : ""
    const status = statusHeader === "default" || statusHeader === "is_default"
      ? /^(1|1\.0|true|yes|y|default)$/i.test(rawStatus) ? "Default" : /^(0|0\.0|false|no|n|fully paid|paid)$/i.test(rawStatus) ? "Fully Paid" : "Current"
      : rawStatus || "Current"
    const dti = valueOr(row, "dti", 20)
    const rate = valueOr(row, "rate", 12)
    const pd = Math.min(90, (gradePD[grade] ?? 7) * (0.55 + dti / 55 * 0.85))
    const rawPurpose = get(row, "purpose")
    const purpose = rawPurpose ? rawPurpose.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim() : "Other"
    return [{
      id: get(row, "id") || `CSV-${index + 1}`,
      amount,
      rate,
      dti,
      grade,
      income: valueOr(row, "income", 80000),
      purpose,
      status,
      pd,
      revolving: valueOr(row, "revolving", 45),
      term: valueOr(row, "term", 36),
    }]
  })
  return { loans, excludedRows }
}

export function parseLoanCsv(text: string): ParsedLoanPortfolio {
  const parsed = Papa.parse<RawRecord>(text, { header: true, skipEmptyLines: true, dynamicTyping: false })
  const fields = (parsed.meta.fields ?? []).map(field => field.replace(/^\ufeff/, ""))
  if (!fields.length) throw new Error("The CSV needs a header row.")
  const rows = parsed.data.filter(row => fields.some(field => !isMissing(row[field])) || (Array.isArray(row.__parsed_extra) && row.__parsed_extra.some(value => !isMissing(value))))
  if (!rows.length) throw new Error("This CSV has no loan rows.")
  const extraColumnCount = rows.reduce((maximum, row) => Math.max(maximum, Array.isArray(row.__parsed_extra) ? row.__parsed_extra.length : 0), 0)
  const audit = auditRawRows(fields, rows, extraColumnCount, parsed.errors.length)
  const mappedFields: MappedField[] = fieldSpecs.map(spec => {
    const source = fields.find(field => (spec.aliases as readonly string[]).includes(normalizeHeader(field))) ?? null
    return { key: spec.key, label: spec.label, source }
  })
  if (!mappedFields.find(field => field.key === "amount")?.source) {
    throw new Error("Could not find a loan amount column. Try loan_amnt, loan_amount, amount, or funded_amnt.")
  }
  const modeled = modelLoans(rows, mappedFields)
  if (!modeled.loans.length) throw new Error("No rows with a positive loan amount could be modeled.")
  return { loans: modeled.loans, audit, mappedFields, excludedRows: modeled.excludedRows }
}
