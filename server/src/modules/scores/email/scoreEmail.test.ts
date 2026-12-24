import ExcelJS from "exceljs"
import { describe, expect, it } from "vitest"
import { EMPTY_METRICS, emptyBlocks, foldChecklist, foldTickets } from "../scoreBlocks.js"
import { toExplorerRow, type ExplorerRow } from "../scoreExplorer.js"
import { assertSubjectMatches, listsFor, modulesOf, periodText, reportRows, type ReportFigures } from "./scoreEmail.subject.js"
import { MAX_LIST_ROWS, scoreEmailHtml, scoreEmailSubject } from "./scoreEmail.template.js"
import { scoreWorkbook, workbookName } from "./scoreEmail.workbook.js"

const checklist = foldChecklist({
    ...EMPTY_METRICS, due: 10, completed: 8, onTime: 6, completionPct: 80, compliancePct: 90, onTimeOfFinishedPct: 75,
    weightedGood: 90, weightedScored: 100, itemsDue: 120, itemsDone: 100, answersChecked: 95, answersRight: 88,
})
const row = (id: string, name: string, extra: Partial<ExplorerRow> = {}): ExplorerRow => ({ ...toExplorerRow({ id, name, kind: "person" }, { ...emptyBlocks(), checklist }), ...extra })

const figures = (over: Partial<ReportFigures> = {}): ReportFigures => ({
    title: "Rohru Store", from: "2026-12-01", to: "2026-12-24", modules: modulesOf(), total: row("total", "Total"),
    lists: [{ list: "person", rows: [row("a", "Asha", { departmentName: "Sales" })] }], ...over,
})
const html = (over: Partial<Parameters<typeof scoreEmailHtml>[0]> = {}) =>
    scoreEmailHtml({ figures: figures(), orgName: "Karya", senderName: "Ravi", recipientName: "Asha", link: "https://app.test/admin/scores?from=a&to=b", ...over })

describe("what a report covers", () => {
    it("breaks each subject into the levels under it", () => {
        expect(listsFor("org")).toEqual(["store", "department"])
        expect(listsFor("store")).toEqual(["department", "person"])
        expect(listsFor("department")).toEqual(["person", "checklist"])
        expect(listsFor("person")).toEqual(["checklist"])
    })
    it("lists no checklists in a ticket or delegation report", () => {
        expect(listsFor("department", "ticket")).toEqual(["person"])
        expect(listsFor("person", "delegation")).toEqual([])
        expect(listsFor("person", "checklist")).toEqual(["checklist"])
    })
    it("refuses an id that is another kind of thing", () => {
        expect(() => assertSubjectMatches("store", "person")).toThrow()
        expect(() => assertSubjectMatches("store", "store")).not.toThrow()
        expect(() => assertSubjectMatches("org", undefined)).not.toThrow()
    })
    it("puts the best first and drops rows with nothing due", () => {
        const rows = [row("a", "A", { overall: 50 }), row("b", "B", { overall: 90 }), row("c", "C", { totalDue: 0 }), row("d", "D", { overall: null })]
        expect(reportRows(rows).map((r) => r.id)).toEqual(["b", "a", "d"])
    })
    it("writes the period in words", () => {
        expect(periodText("2026-12-01", "2026-12-24")).toBe("1 Dec 2026 to 24 Dec 2026")
        expect(periodText("2026-12-01", "2026-12-01")).toBe("1 Dec 2026")
    })
})

describe("the email", () => {
    it("carries completion, compliance and every count", () => {
        const out = html()
        for (const text of ["Rohru Store", "Hi Asha", "Ravi sent you", "Completion", "80%", "Compliance", "90%", "(6 on time, 2 late)", "100 of 120 answered, 20 not answered", "88 of 95 checked answers were right", "Sales"]) expect(out).toContain(text)
        expect(scoreEmailSubject({ figures: figures(), orgName: "Karya" })).toBe("Karya: Rohru Store score report, 1 Dec 2026 to 24 Dec 2026")
    })
    it("never shows a missing figure as a broken number", () => {
        const now = new Date("2026-12-20T12:00:00Z")
        const ticket = foldTickets([{ status: "OPEN", tatDueAt: new Date("2026-12-10T12:00:00Z"), submittedAt: null, closedAt: null } as never], now, { from: new Date("2026-12-01"), to: new Date("2026-12-31") } as never)
        const total = toExplorerRow({ id: "t", name: "Total", kind: "total" }, { ...emptyBlocks(), ticket })
        const out = html({ figures: figures({ total }) })
        expect(out).not.toMatch(/NaN|undefined|null/)
        expect(out).toContain("Nothing due in this period.")
    })
    it("treats names and notes as text, never as markup", () => {
        const out = html({ note: "<script>x</script>", recipientName: "<b>A</b>", figures: figures({ title: "<img src=x>", lists: [{ list: "person", rows: [row("a", "<i>Z</i>")] }] }) })
        for (const tag of ["<script>", "<b>A</b>", "<img src=x>", "<i>Z</i>"]) expect(out).not.toContain(tag)
        expect(out).toContain("&lt;script&gt;")
        expect(out).toContain('href="https://app.test/admin/scores?from=a&amp;to=b"')
    })
    it("shortens a long list and says how many more there are", () => {
        const rows = Array.from({ length: MAX_LIST_ROWS + 4 }, (_, i) => row(`p${i}`, `Person ${i}`))
        const out = html({ figures: figures({ lists: [{ list: "person", rows }] }) })
        expect(out).toContain("and 4 more in the attached file")
        expect(out).not.toContain(`Person ${MAX_LIST_ROWS}<`)
    })
    it("shows only the chosen kind of work", () => {
        const out = html({ figures: figures({ modules: modulesOf("ticket") }) })
        expect(out).toContain("Tickets")
        expect(out).not.toContain(">Delegations<")
    })
})

describe("the attached workbook", () => {
    it("has a summary and one sheet per list, with every row", async () => {
        const rows = Array.from({ length: 30 }, (_, i) => row(`p${i}`, `Person ${i}`))
        const workbook = new ExcelJS.Workbook()
        const file = await scoreWorkbook(figures({ lists: [{ list: "person", rows }, { list: "checklist", rows: [] }] }))
        await workbook.xlsx.load(file as unknown as Parameters<typeof workbook.xlsx.load>[0])
        expect(workbook.worksheets.map((s) => s.name)).toEqual(["Summary", "People"])
        const people = workbook.getWorksheet("People")!
        expect(people.rowCount).toBe(34)
        const head = people.getRow(4).values as string[]
        expect(people.getRow(5).getCell(head.indexOf("Checklists compliance %")).value).toBe(90)
        expect(people.getRow(5).getCell(head.indexOf("Questions due")).value).toBe(120)
    })
    it("names the file after the report", () => {
        expect(workbookName(figures())).toBe("rohru-store-report-2026-12-01-to-2026-12-24.xlsx")
        expect(workbookName(figures({ title: "रोहड़ू" }))).toBe("score-report-2026-12-01-to-2026-12-24.xlsx")
    })
})
