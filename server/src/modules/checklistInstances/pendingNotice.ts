import { noticeDaysFor, type DatedRecurrence } from "../checklistDefinitions/dayWindow.js"
import { groupBy, groupValues } from "../../utils/groupBy.js"

/** Extra reminders in the last days before the due date. */
const COUNTDOWN_DAYS = [2, 1] as const
const DAY_MS = 86_400_000
const TITLE_MAX = 180
const QUESTION_MAX = 140

export type PendingRun = {
    id: string
    title: string
    recurrence: DatedRecurrence
    /** The due day as a UTC midnight. */
    dueOn: Date
    /** Days until the due day; negative once it has passed. */
    daysLeft: number
    earlyDays: number
    lateDays: number
    /** Open until it is submitted, so reminders go on after the due date. */
    staysOpen?: boolean
    /** The last reminder day already sent, or null when none was. */
    dueNoticeDaysLeft: number | null
}

export type RunQuestions = { total: number; first: string }

type Window = Pick<PendingRun, "recurrence" | "daysLeft" | "earlyDays" | "lateDays" | "staysOpen">

const WEEK_DAYS = 7

/** The day after it was due, then once a week, up to today. */
const weeklyFrom = (daysLeft: number): number[] =>
    [-1, ...Array.from({ length: Math.max(0, Math.floor(-daysLeft / WEEK_DAYS)) }, (_, week) => -WEEK_DAYS * (week + 1))]

/** The days a run's reminders go out, counted down to its due day: 5, 2, 1, -1, -5 for a monthly one. All fall while it can be filled. */
export const reminderDays = ({ recurrence, daysLeft, earlyDays, lateDays, staysOpen }: Window): number[] => {
    const farthest = noticeDaysFor(recurrence)
    const first = Math.min(farthest, earlyDays)
    const before = [first, ...COUNTDOWN_DAYS.filter((day) => day < first)]
    if (staysOpen) return [...before, ...weeklyFrom(daysLeft)]
    const after = lateDays > 0 ? [...new Set([-1, -Math.min(farthest, lateDays)])] : []
    return [...before, ...after]
}

/**
 * The reminder a run owes now, or null. It is the latest reminder day reached, so one missed while the server was down
 * is caught up once, and every reminder goes out at most once.
 */
export const reminderDue = (run: Window & Pick<PendingRun, "dueNoticeDaysLeft">): number | null => {
    const reached = reminderDays(run).filter((day) => day >= run.daysLeft).at(-1)
    if (reached === undefined) return null
    return run.dueNoticeDaysLeft === null || run.dueNoticeDaysLeft > reached ? reached : null
}

export type PendingNotice = { recipientIds: string[]; runs: PendingRun[] }

/**
 * One notice per person and recurrence, covering everything of that recurrence still waiting for them, sent when any
 * of those runs owes a reminder. People waiting on exactly the same runs share a notice.
 */
export const planNotices = (runs: readonly PendingRun[], dueIds: ReadonlySet<string>, assigneesOf: ReadonlyMap<string, readonly string[]>): PendingNotice[] => {
    const waiting = runs.flatMap((run) => (assigneesOf.get(run.id) ?? []).map((userId) => ({ userId, run })))
    const perPerson = [...groupBy(waiting, ({ userId, run }) => `${userId}|${run.recurrence}`).values()]
        .filter((rows) => rows.some(({ run }) => dueIds.has(run.id)))
        .map((rows) => ({ userId: rows[0]!.userId, runs: rows.map(({ run }) => run).sort((a, b) => a.daysLeft - b.daysLeft || a.id.localeCompare(b.id)) }))
    const shared = groupBy(perPerson, ({ runs: own }) => own.map((run) => run.id).join("|"))
    return [...shared.values()].map((people) => ({ recipientIds: people.map((p) => p.userId), runs: people[0]!.runs }))
}

const RECURRENCE_WORD: Record<DatedRecurrence, string> = {
    TWICE_WEEKLY: "twice-a-week",
    WEEKLY: "weekly",
    TWICE_MONTHLY: "twice-a-month",
    MONTHLY: "monthly",
    QUARTERLY: "quarterly",
    YEARLY: "yearly",
}

const DAY_FMT = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })

const shorten = (text: string, max: number) => {
    const clean = text.replace(/\s+/g, " ").trim()
    return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

const whenText = ({ daysLeft, lateDays, staysOpen }: PendingRun): string => {
    if (daysLeft > 1) return `Due in ${daysLeft} days`
    if (daysLeft === 1) return "Due tomorrow"
    if (daysLeft === 0) return "Due today"
    return !staysOpen && -daysLeft >= lateDays ? "Overdue, last day" : "Overdue"
}

const timingText = (run: PendingRun, many: boolean): string => {
    const it = many ? "The first" : "It"
    const them = many ? "them" : "it"
    if (run.daysLeft > 0) return `${it} is due on ${DAY_FMT.format(run.dueOn)}. You can submit ${them} early.`
    if (run.daysLeft === 0) return `${it} is due today.`
    if (run.staysOpen) return `${it} was due on ${DAY_FMT.format(run.dueOn)}. It stays open until you submit it; it counts as filled late.`
    const lastDay = DAY_FMT.format(new Date(run.dueOn.getTime() + run.lateDays * DAY_MS))
    return `${it} was due on ${DAY_FMT.format(run.dueOn)}. You can still submit it until the end of ${lastDay}; it counts as filled late.`
}

const TYPE_RULES: readonly { when: (daysLeft: number) => boolean; type: string }[] = [
    { when: (daysLeft) => daysLeft < 0, type: "CHECKLIST_OVERDUE" },
    { when: (daysLeft) => daysLeft <= COUNTDOWN_DAYS[0], type: "CHECKLIST_DUE_COUNTDOWN" },
    { when: () => true, type: "CHECKLIST_UPCOMING" },
]

/** What a notice says: the question itself when it is the only one waiting, otherwise a summary. The most urgent run sets the timing. */
export const noticeContent = (runs: readonly PendingRun[], questionsOf: ReadonlyMap<string, RunQuestions>) => {
    const lead = runs[0]!
    const word = RECURRENCE_WORD[lead.recurrence]
    const total = runs.reduce((sum, run) => sum + (questionsOf.get(run.id)?.total ?? 0), 0)
    const many = runs.length > 1
    const question = !many && total === 1 ? shorten(questionsOf.get(lead.id)!.first, QUESTION_MAX) : null
    const subject = question ?? (many ? `${runs.length} ${word} checklists` : lead.title)
    const pending = question
        ? `Your ${word} task "${question}" is pending; please fill it out.`
        : many
            ? `Your ${runs.length} ${word} checklists are pending; please fill them out.`
            : `Your ${word} checklist is pending; please fill it out.`
    return {
        type: TYPE_RULES.find((rule) => rule.when(lead.daysLeft))!.type,
        title: shorten(`${whenText(lead)}: ${subject}`, TITLE_MAX),
        message: `${pending} ${timingText(lead, many)}`,
        checklistInstanceId: many ? undefined : lead.id,
    }
}

/** Which runs to mark as reminded, by reminder day, leaving out any whose notice failed so it is tried again. */
export const marksToSave = (due: ReadonlyMap<string, number>, failed: readonly PendingNotice[]): Map<number, string[]> => {
    const failedIds = new Set(failed.flatMap((notice) => notice.runs.map((run) => run.id)))
    return groupValues([...due].filter(([id]) => !failedIds.has(id)), ([, day]) => day, ([id]) => id)
}
