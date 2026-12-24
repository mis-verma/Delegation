import ExcelJS from "exceljs"
import type { ExplorerModule, ExplorerRow } from "../scoreExplorer.js"
import { finishedOnTime, LIST_NAME, MODULE_NAME, periodText, type ReportFigures, type ReportList } from "./scoreEmail.subject.js"

type Cell = string | number | null
type Column = { label: string; cell: (r: ExplorerRow) => Cell }

const FILL = { head: "FF2F4FB8", good: "FFE6F6EC", fair: "FFFFF3DC", low: "FFFDE7E7" } as const
const NAME_WIDTH = 34

const moduleColumns = (m: ExplorerModule): Column[] => {
    const name = MODULE_NAME[m]
    const shared: Column[] = [
        { label: `${name} due`, cell: (r) => r[m].due },
        { label: `${name} done`, cell: (r) => r[m].done },
        { label: `${name} on time`, cell: (r) => finishedOnTime(r[m]) },
        { label: `${name} late`, cell: (r) => r[m].late },
        { label: `${name} not done`, cell: (r) => r[m].notDone },
        { label: `${name} still open`, cell: (r) => r[m].open },
        { label: `${name} completion %`, cell: (r) => r[m].completion },
        { label: `${name} compliance %`, cell: (r) => r[m].compliance },
        { label: `${name} on time %`, cell: (r) => r[m].onTimeOfFinishedPct },
        { label: `${name} score %`, cell: (r) => r[m].score },
    ]
    return [...shared, ...OWN_COLUMNS[m]]
}

const OWN_COLUMNS: Record<ExplorerModule, readonly Column[]> = {
    checklist: [
        { label: "Questions due", cell: (r) => r.checklist.questionsDue },
        { label: "Questions answered", cell: (r) => r.checklist.questionsDone },
        { label: "Answers checked", cell: (r) => r.checklist.answersChecked },
        { label: "Answers right", cell: (r) => r.checklist.answersRight },
    ],
    ticket: [{ label: "Tickets sent back or reopened", cell: (r) => r.ticket.reopened }],
    delegation: [{ label: "Delegations overdue", cell: (r) => r.delegation.overdue }],
}

const columnsFor = (list: ReportList | null, modules: readonly ExplorerModule[]): Column[] => [
    { label: "Name", cell: (r) => r.name },
    ...(list === "person" ? [{ label: "Department", cell: (r: ExplorerRow) => r.departmentName ?? "" }] : []),
    { label: "Overall score %", cell: (r) => r.overall },
    { label: "All work due", cell: (r) => r.totalDue },
    ...(list === "checklist" ? (["checklist"] as const) : modules).flatMap(moduleColumns),
]

const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } })
const toneFill = (value: number) => solid(value >= 80 ? FILL.good : value >= 50 ? FILL.fair : FILL.low)

const addSheet = (workbook: ExcelJS.Workbook, name: string, figures: ReportFigures, columns: Column[], rows: readonly ExplorerRow[]) => {
    const sheet = workbook.addWorksheet(name)
    columns.forEach((_, i) => { sheet.getColumn(i + 1).width = i === 0 ? NAME_WIDTH : 14 })
    sheet.addRow([`${figures.title} score report`]).font = { bold: true, size: 14 }
    sheet.addRow([periodText(figures.from, figures.to)])
    sheet.addRow([])
    const head = sheet.addRow(columns.map((c) => c.label))
    head.height = 34
    head.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } }
        cell.fill = solid(FILL.head)
        cell.alignment = { vertical: "middle", wrapText: true }
    })
    sheet.views = [{ state: "frozen", xSplit: 1, ySplit: head.number }]
    for (const r of rows) {
        const row = sheet.addRow(columns.map((c) => c.cell(r)))
        columns.forEach((c, i) => {
            const cell = row.getCell(i + 1)
            if (!c.label.endsWith("%") || typeof cell.value !== "number") return
            cell.fill = toneFill(cell.value)
            cell.numFmt = '0.0"%"'
        })
    }
}

export const scoreWorkbook = async (figures: ReportFigures): Promise<Buffer> => {
    const workbook = new ExcelJS.Workbook()
    addSheet(workbook, "Summary", figures, columnsFor(null, figures.modules), [{ ...figures.total, name: figures.title }])
    for (const { list, rows } of figures.lists) {
        if (rows.length) addSheet(workbook, LIST_NAME[list], figures, columnsFor(list, figures.modules), rows)
    }
    return Buffer.from(await workbook.xlsx.writeBuffer())
}

export const workbookName = ({ title, from, to }: ReportFigures) =>
    `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "score"}-report-${from}-to-${to}.xlsx`
