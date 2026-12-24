import { escapeHtml } from "../../../utils/escapeHtml.js"
import type { ExplorerModule, ExplorerRow } from "../scoreExplorer.js"
import { finishedOnTime, LIST_NAME, MODULE_NAME, periodText, type ReportFigures } from "./scoreEmail.subject.js"

/** Mail apps ignore stylesheets and theme tokens, so the colours are written out and every style sits on its element. */
const COLOR = { ink: "#111827", text: "#374151", muted: "#6b7280", line: "#e5e7eb", page: "#f3f4f6", card: "#ffffff", brand: "#2f4fb8" } as const
const BAND = {
    good: { word: "Good", ink: "#15803d", fill: "#e6f6ec" },
    fair: { word: "Fair", ink: "#b45309", fill: "#fff3dc" },
    low: { word: "Low", ink: "#b91c1c", fill: "#fde7e7" },
    none: { word: "No score", ink: COLOR.muted, fill: COLOR.page },
} as const
const FONT = "font-family:Arial,Helvetica,sans-serif"

/** The rest of a long list is in the attached workbook. */
export const MAX_LIST_ROWS = 15

const bandOf = (value: number | null) => (value === null ? BAND.none : value >= 80 ? BAND.good : value >= 50 ? BAND.fair : BAND.low)
const pct = (value: number | null) => (value === null ? "–" : `${Math.round(value * 10) / 10}%`)
const count = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-IN")

const table = (style: string, body: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;${style}">${body}</table>`
const pill = (value: number | null) => {
    const band = bandOf(value)
    return `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${band.fill};color:${band.ink};font-size:13px;font-weight:700">${band.word}</span>`
}

const figure = (label: string, value: number | null) =>
    `<td width="33%" valign="top" style="padding:8px 8px 0 0"><div style="font-size:12px;color:${COLOR.muted}">${label}</div><div style="font-size:18px;font-weight:700;color:${bandOf(value).ink}">${pct(value)}</div></td>`

const questionsLine = ({ checklist: c }: ExplorerRow) =>
    c.questionsDue > 0
        ? `<br>Questions: ${count(c.questionsDone)} of ${count(c.questionsDue)} answered, ${count(Math.max(0, c.questionsDue - c.questionsDone))} not answered. ${count(c.answersRight)} of ${count(c.answersChecked)} checked answers were right.`
        : ""

const EXTRA: Record<ExplorerModule, (total: ExplorerRow) => string> = {
    checklist: questionsLine,
    ticket: ({ ticket: t }) => (t.reopened > 0 ? `<br>${count(t.reopened)} sent back or reopened.` : ""),
    delegation: ({ delegation: d }) => (d.overdue > 0 ? `<br>${count(d.overdue)} overdue now.` : ""),
}

const moduleCard = (module: ExplorerModule, total: ExplorerRow) => {
    const b = total[module]
    const heading = `<div style="font-size:15px;font-weight:700;color:${COLOR.ink}">${MODULE_NAME[module]}</div>`
    const body = b.due === 0
        ? `<div style="font-size:13px;color:${COLOR.muted};padding-top:4px">Nothing due in this period.</div>`
        : table("", `<tr>${figure("Completion", b.completion)}${figure("Compliance", b.compliance)}${figure("On time", b.onTimeOfFinishedPct)}</tr>`) +
          `<div style="font-size:13px;line-height:1.6;color:${COLOR.text};padding-top:8px"><b>${count(b.due)}</b> due, <b>${count(b.done)}</b> done (${count(finishedOnTime(b))} on time, ${count(b.late)} late), <b>${count(b.notDone)}</b> not done${b.open > 0 ? `, ${count(b.open)} still open` : ""}.${EXTRA[module](total)}</div>`
    return `<tr><td style="padding:0 0 12px">${table(`border:1px solid ${COLOR.line};border-radius:12px;border-collapse:separate`, `<tr><td style="padding:14px 16px">${heading}${body}</td></tr>`)}</td></tr>`
}

const CELL = `padding:9px 5px;border-bottom:1px solid ${COLOR.line};font-size:13px`
const doneOf = (r: ExplorerRow) => r.checklist.done + r.ticket.done + r.delegation.done
const notDoneOf = (r: ExplorerRow) => r.checklist.notDone + r.ticket.notDone + r.delegation.notDone

const listTable = ({ list, rows }: ReportFigures["lists"][number]) => {
    const head = ["Name", "Score", "Due", "Done", "Not done"]
        .map((label, i) => `<th align="${i === 0 ? "left" : "right"}" style="${CELL};color:${COLOR.muted};font-weight:600">${label}</th>`).join("")
    const body = rows.slice(0, MAX_LIST_ROWS).map((r) => {
        const detail = list === "person" && r.departmentName ? `<div style="font-size:12px;color:${COLOR.muted}">${escapeHtml(r.departmentName)}</div>` : ""
        const numbers = [r.totalDue, doneOf(r), notDoneOf(r)].map((n) => `<td align="right" style="${CELL};color:${COLOR.text}">${count(n)}</td>`).join("")
        return `<tr><td style="${CELL};color:${COLOR.ink}">${escapeHtml(r.name)}${detail}</td><td align="right" style="${CELL};font-weight:700;color:${bandOf(r.overall).ink}">${pct(r.overall)}</td>${numbers}</tr>`
    }).join("")
    const more = rows.length > MAX_LIST_ROWS ? `<div style="font-size:13px;color:${COLOR.muted};padding-top:8px">and ${rows.length - MAX_LIST_ROWS} more in the attached file.</div>` : ""
    return `<tr><td style="padding:12px 0 8px"><div style="font-size:15px;font-weight:700;color:${COLOR.ink};padding-bottom:4px">${LIST_NAME[list]}</div>${table("", `<tr>${head}</tr>${body}`)}${more}</td></tr>`
}

export type ScoreEmailInput = {
    figures: ReportFigures
    orgName: string
    senderName: string
    recipientName: string
    note?: string
    link: string
}

export const scoreEmailSubject = ({ figures, orgName }: Pick<ScoreEmailInput, "figures" | "orgName">) =>
    `${orgName}: ${figures.title} score report, ${periodText(figures.from, figures.to)}`

export const scoreEmailHtml = ({ figures, orgName, senderName, recipientName, note, link }: ScoreEmailInput): string => {
    const { title, total, modules, lists } = figures
    const period = periodText(figures.from, figures.to)
    const noteBlock = note ? `<div style="margin:0 0 16px;padding:10px 14px;border-left:3px solid ${COLOR.brand};background:${COLOR.page};font-size:14px;line-height:1.6;color:${COLOR.text};white-space:pre-line">${escapeHtml(note)}</div>` : ""
    const score = table("margin-bottom:16px", `<tr><td><div style="font-size:13px;color:${COLOR.muted}">Overall score</div><div style="font-size:34px;line-height:1.25;font-weight:700;color:${COLOR.ink}">${pct(total.overall)}</div></td><td align="right" valign="middle">${pill(total.overall)}<div style="font-size:13px;color:${COLOR.muted};padding-top:6px">${count(total.totalDue)} items due</div></td></tr>`)
    const button = `<a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:${COLOR.brand};color:#ffffff;font-size:14px;font-weight:700;text-decoration:none">Open in ${escapeHtml(orgName)}</a>`
    const card = [
        `<tr><td style="padding:22px 20px;background:${COLOR.brand};color:#ffffff"><div style="font-size:13px">${escapeHtml(orgName)} score report</div><div style="font-size:22px;line-height:1.35;font-weight:700">${escapeHtml(title)}</div><div style="font-size:13px;padding-top:2px">${period}</div></td></tr>`,
        `<tr><td style="padding:22px 20px"><p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${COLOR.text}">Hi ${escapeHtml(recipientName)},<br>${escapeHtml(senderName)} sent you this report. The full figures are in the attached Excel file.</p>${noteBlock}${score}${table("", [...modules.map((m) => moduleCard(m, total)), ...lists.filter((l) => l.rows.length > 0).map(listTable)].join(""))}<div style="padding-top:14px">${button}</div></td></tr>`,
        `<tr><td style="padding:14px 20px;border-top:1px solid ${COLOR.line};font-size:12px;line-height:1.6;color:${COLOR.muted}">Completion is the work done out of the work due. Compliance is the checked answers that were right for checklists, and the work finished on time out of the work due for tickets and delegations.</td></tr>`,
    ].join("")
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>` +
        `<body style="margin:0;padding:0;background:${COLOR.page};${FONT}"><div style="display:none;max-height:0;overflow:hidden">Overall ${pct(total.overall)}, ${count(total.totalDue)} items due, ${period}</div>` +
        table(`background:${COLOR.page}`, `<tr><td align="center" style="padding:20px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;border-collapse:separate;background:${COLOR.card};border:1px solid ${COLOR.line};border-radius:16px;overflow:hidden;${FONT}">${card}</table></td></tr>`) +
        `</body></html>`
}
