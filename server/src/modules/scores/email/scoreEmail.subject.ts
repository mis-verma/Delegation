import { AppError } from "../../../utils/AppError.js"
import type { ExplorerModule, ExplorerRow, ExplorerView } from "../scoreExplorer.js"
import { EXPLORER_MODULES } from "../scoreExplorer.js"

export const REPORT_SUBJECTS = ["org", "store", "department", "person"] as const
export type ReportSubject = (typeof REPORT_SUBJECTS)[number]
export type ReportList = Exclude<ExplorerView, "module">

export const MODULE_NAME: Record<ExplorerModule, string> = { checklist: "Checklists", ticket: "Tickets", delegation: "Delegations" }
export const LIST_NAME: Record<ReportList, string> = { store: "Stores", department: "Departments", person: "People", checklist: "Checklists" }

/** What each report breaks its subject into, one level down and then the next. */
const LISTS: Record<ReportSubject, readonly ReportList[]> = {
    org: ["store", "department"],
    store: ["department", "person"],
    department: ["person", "checklist"],
    person: ["checklist"],
}

/** Tickets and delegations have no checklists to list, so those reports fall back to the totals alone. */
export const listsFor = (subject: ReportSubject, module?: ExplorerModule): readonly ReportList[] =>
    LISTS[subject].filter((list) => list !== "checklist" || !module || module === "checklist")

export type ReportFigures = {
    title: string
    from: string
    to: string
    modules: readonly ExplorerModule[]
    total: ExplorerRow
    lists: { list: ReportList; rows: ExplorerRow[] }[]
}

export const modulesOf = (module?: ExplorerModule): readonly ExplorerModule[] => (module ? [module] : EXPLORER_MODULES)

/** Best first; rows with nothing due have nothing to report. */
export const reportRows = (rows: readonly ExplorerRow[]): ExplorerRow[] =>
    rows.filter((r) => r.totalDue > 0).sort((a, b) => (b.overall ?? -1) - (a.overall ?? -1) || a.name.localeCompare(b.name))

/** Work handed in on time counts at once, so on time and late add up to done. */
export const finishedOnTime = (b: { done: number; late: number }) => b.done - b.late

export const assertSubjectMatches = (subject: ReportSubject, parentKind: string | undefined) => {
    if (subject !== "org" && subject !== parentKind) throw AppError.notFound(`That ${subject} was not found`)
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const dayText = (day: string) => {
    const [y, m, d] = day.split("-").map(Number) as [number, number, number]
    return `${d} ${MONTHS[m - 1]} ${y}`
}
export const periodText = (from: string, to: string) => (from === to ? dayText(from) : `${dayText(from)} to ${dayText(to)}`)
