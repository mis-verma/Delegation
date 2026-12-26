import { db } from "../../config/db.js"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { checklistDefinitions, stores, users } from "../../db/schema/index.js"
import { CHECKLIST_RECURRENCES, MAX_EARLY_LATE_DAYS, type ChecklistRecurrence, type ChecklistResponseMode } from "../../db/schema/checklistDefinition.js"
import { env } from "../../config/env.js"
import { AppError } from "../../utils/AppError.js"
import { parseSheetRecords, type SheetRecord } from "../../utils/sheetRows.js"
import { matchExactOrFuzzy, type MatchConfidence } from "../../utils/fuzzyMatch.js"
import { matchPerson, personLabel, type MatchablePerson } from "../../utils/orgMatch.js"
import { checklistDefinitionService } from "./checklistDefinition.service.js"
import type { ChecklistCreateImportPublishInput } from "./checklistCreateImport.validation.js"
import type { CreateChecklistDefinitionInput } from "./checklistDefinition.validation.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { canStayOpen, isTimedRecurrence, lateWindowProblem, sameOpenAndCloseProblem } from "./lateWindow.js"
import { parseClockText, parseDateText, parseDayCount, parseTimeSlot } from "./checklistImportTimes.js"
import { answerItemFields, CHOICE_ANSWER_MODES, DEFAULT_ANSWER_MODE, parseOptions, readAnswerMode, readAuditAnswer, readAuditItems, readIsAudit, type AnswerMode } from "./checklistCreateAnswer.js"

export type CreateImportRawRow = {
    rowIndex: number
    checklistName: string
    recurrenceText: string
    kindText: string
    question: string
    answerText: string
    optionsText: string
    auditPeopleText: string
    personName: string
    storeName: string
    opensText: string
    closesText: string
    lateText: string
    slotText: string
    dueText: string
    earlyText: string
    lateDaysText: string
    staysOpenText: string
}

export type RowTimes = {
    opensTime: string | null
    cutoffTime: string | null
    lateUntilTime: string | null
    dueDate: string | null
    earlyDays: number | null
    lateDays: number | null
    staysOpen: boolean | null
    problems: string[]
}

export type CreateImportMatchedRow = {
    rowIndex: number
    raw: { checklistName: string; recurrenceText: string; question: string; personName: string; storeName: string }
    answer: AnswerMode
    // The Answer text was filled but is not a known type, so the default was used.
    answerUnknown?: boolean
    isAudit?: boolean
    options: string[]
    auditPeople?: { ids: string[]; unmatched: string[] }
    times?: RowTimes
    recurrence: ChecklistRecurrence | null
    personId: string | null
    personMatchConfidence: MatchConfidence
    storeId: string | null
    storeMatchConfidence: MatchConfidence
}

export type CreateImportItemPreview = {
    label: string
    answer: AnswerMode
    options: string[]
    conflict: boolean
    /** Only for a team check: what to tick, and who is checked. */
    audit?: { accessories: string[]; criticalAccessories: string[]; auditUserIds: string[] }
}

export type CreateImportGroupPreview = {
    key: string
    checklistName: string
    recurrence: ChecklistRecurrence | null
    /** Scored by marks and kept out of the checklist scores. One row saying so is enough. */
    isAudit: boolean
    rowIndexes: number[]
    items: CreateImportItemPreview[]
    personIds: string[]
    unmatchedPeople: string[]
    storeIds: string[]
    unmatchedStores: string[]
    opensTime: string | null
    cutoffTime: string | null
    lateUntilTime: string | null
    dueDate: string | null
    earlyDays: number | null
    lateDays: number | null
    staysOpen: boolean | null
    timeConflict: boolean
    timeProblems: string[]
}

export type CreateImportPreviewResult = {
    rows: CreateImportMatchedRow[]
    groups: CreateImportGroupPreview[]
    /** Names in the sheet that a checklist already has, in lower case. */
    existingNames: string[]
    stores: { id: string; name: string }[]
    users: { id: string; name: string; email: string }[]
    warnings: string[]
}

export type CreateImportGroupInput = ChecklistCreateImportPublishInput["groups"][number]

export type CreateImportSchedule = { startDate?: string; opensTime?: string; cutoffTime?: string; lateUntilTime?: string; responseMode?: ChecklistResponseMode }

export type CreateImportSummary = {
    created: number
    /** `index` is the checklist's place in the batch that was sent. */
    failed: { index: number; name: string; message: string }[]
}

const HEADER_ALIASES: Record<string, keyof Omit<CreateImportRawRow, "rowIndex">> = {
    "checklist name": "checklistName",
    "checklist": "checklistName",
    "type": "recurrenceText",
    "recurrence": "recurrenceText",
    "frequency": "recurrenceText",
    "kind": "kindText",
    "checklist or audit": "kindText",
    "question": "question",
    "task": "question",
    "item": "question",
    "checklist task name": "question",
    "task name": "question",
    "answer": "answerText",
    "answer type": "answerText",
    "question type": "answerText",
    "photos required": "answerText",
    "photo required": "answerText",
    "photo": "answerText",
    "photos": "answerText",
    "requires photo": "answerText",
    "options": "optionsText",
    "choices": "optionsText",
    "answer options": "optionsText",
    "audit people": "auditPeopleText",
    "people to audit": "auditPeopleText",
    "who gets audited": "auditPeopleText",
    "person": "personName",
    "assignee": "personName",
    "assigned to": "personName",
    "email": "personName",
    "user": "personName",
    "users": "personName",
    "store": "storeName",
    "stores": "storeName",
    "location": "storeName",
    "opens": "opensText",
    "opens at": "opensText",
    "open time": "opensText",
    "start time": "opensText",
    "start": "opensText",
    "closes": "closesText",
    "closes at": "closesText",
    "close time": "closesText",
    "cutoff": "closesText",
    "due time": "closesText",
    "due by": "closesText",
    "deadline": "closesText",
    "end time": "closesText",
    "late until": "lateText",
    "late till": "lateText",
    "overdue until": "lateText",
    "overdue till": "lateText",
    "fill until": "lateText",
    "time slot": "slotText",
    "time": "slotText",
    "timing": "slotText",
    "timings": "slotText",
    "hours": "slotText",
    "slot": "slotText",
    "due date": "dueText",
    "due on": "dueText",
    "first due date": "dueText",
    "due": "dueText",
    "shows early (days)": "earlyText",
    "shows early": "earlyText",
    "early days": "earlyText",
    "can finish late (days)": "lateDaysText",
    "can finish late": "lateDaysText",
    "late days": "lateDaysText",
    "grace days": "lateDaysText",
    "stays open until done": "staysOpenText",
    "stays open": "staysOpenText",
    "open until done": "staysOpenText",
}

const EMPTY_ITEM_DEFAULTS = {
    floor: undefined, sectionOwnerId: undefined,
    section: undefined, maxImageCount: undefined, requiresLivePhoto: undefined, referenceImageUrl: undefined,
    isCritical: undefined, allowNotApplicable: undefined, itemType: undefined, auditUserIds: undefined,
    accessories: undefined, accessoriesFemale: undefined, accessoriesMale: undefined, accessoriesByType: undefined,
    criticalAccessories: undefined, accessoryPoints: undefined, auditPhotoOnlyOnMiss: undefined,
    numberEntryUnit: undefined, numberEntryMin: undefined, numberEntryMax: undefined, ratingScale: undefined,
    options: undefined, gpsTargetLat: undefined, gpsTargetLng: undefined, gpsRadiusMeters: undefined,
    signatureLabels: undefined, qrExpectedValue: undefined, cashExpectedAmount: undefined,
    acceptableAnswers: undefined, acceptableMin: undefined, acceptableMax: undefined,
    yesActions: undefined, noActions: undefined,
} as const

const RECURRENCE_ALIASES: Record<string, ChecklistRecurrence> = {
    daily: "DAILY",
    weekly: "WEEKLY",
    monthly: "MONTHLY",
    quarterly: "QUARTERLY",
    yearly: "YEARLY",
    annual: "YEARLY",
    "one time": "ONE_TIME",
    "one-time": "ONE_TIME",
    once: "ONE_TIME",
    "twice weekly": "TWICE_WEEKLY",
    "twice a week": "TWICE_WEEKLY",
    "twice monthly": "TWICE_MONTHLY",
    "twice a month": "TWICE_MONTHLY",
}

export const parseRecurrenceText = (raw: string): ChecklistRecurrence | null => {
    const key = raw.trim().toLowerCase()
    if (!key) return null
    if ((CHECKLIST_RECURRENCES as readonly string[]).includes(key.toUpperCase().replace(/ /g, "_"))) {
        return key.toUpperCase().replace(/ /g, "_") as ChecklistRecurrence
    }
    return RECURRENCE_ALIASES[key] ?? null
}

const buildRowFromRecord = (record: SheetRecord, rowIndex: number): CreateImportRawRow | null => {
    const mapped: Partial<Record<keyof Omit<CreateImportRawRow, "rowIndex">, string>> = {}
    for (const [key, value] of Object.entries(record)) {
        const canonical = HEADER_ALIASES[key.trim().toLowerCase()]
        if (!canonical) continue
        const v = String(value ?? "").trim()
        if (v) mapped[canonical] = v
    }
    if (!mapped.checklistName && !mapped.question && !mapped.personName && !mapped.storeName) return null
    return {
        rowIndex,
        checklistName: mapped.checklistName ?? "",
        recurrenceText: mapped.recurrenceText ?? "",
        kindText: mapped.kindText ?? "",
        question: mapped.question ?? "",
        answerText: mapped.answerText ?? "",
        optionsText: mapped.optionsText ?? "",
        auditPeopleText: mapped.auditPeopleText ?? "",
        personName: mapped.personName ?? "",
        storeName: mapped.storeName ?? "",
        opensText: mapped.opensText ?? "",
        closesText: mapped.closesText ?? "",
        lateText: mapped.lateText ?? "",
        slotText: mapped.slotText ?? "",
        dueText: mapped.dueText ?? "",
        earlyText: mapped.earlyText ?? "",
        lateDaysText: mapped.lateDaysText ?? "",
        staysOpenText: mapped.staysOpenText ?? "",
    }
}

/**
 * People often fill a checklist's name and type only on its first row. An empty name takes the one above it, and an
 * empty type the one that checklist already has.
 */
export const fillBlankCells = (rows: CreateImportRawRow[]): CreateImportRawRow[] => {
    const typeByName = new Map<string, string>()
    let above = ""
    return rows.map((row) => {
        const checklistName = row.checklistName || above
        const key = checklistName.toLowerCase()
        const recurrenceText = row.recurrenceText || (typeByName.get(key) ?? "")
        above = checklistName
        if (recurrenceText) typeByName.set(key, recurrenceText)
        return { ...row, checklistName, recurrenceText }
    })
}

const YES_NO_WORDS: Record<string, boolean> = { yes: true, y: true, true: true, "1": true, on: true, no: false, n: false, false: false, "0": false, off: false }

export const readRowTimes = (row: Pick<CreateImportRawRow, "opensText" | "closesText" | "lateText" | "slotText" | "dueText" | "earlyText" | "lateDaysText" | "staysOpenText">, recurrence: ChecklistRecurrence | null = null): RowTimes => {
    const problems: string[] = []
    const timed = recurrence === null || isTimedRecurrence(recurrence)
    const dated = recurrence !== "DAILY"
    const windowed = recurrence === null || !isTimedRecurrence(recurrence)
    // A column this kind of checklist never uses is not a problem when it can't be read.
    const read = <T,>(text: string, label: string, used: boolean, parse: (text: string) => T | null): T | null => {
        if (!text) return null
        const parsed = parse(text)
        if (parsed === null && used) problems.push(`${label} "${text}"`)
        return parsed
    }
    const slot = read(row.slotText, "Time slot", timed, parseTimeSlot)
    const days = (text: string) => parseDayCount(text, MAX_EARLY_LATE_DAYS)
    return {
        opensTime: read(row.opensText, "Opens", timed, parseClockText) ?? slot?.opensTime ?? null,
        cutoffTime: read(row.closesText, "Closes", timed, parseClockText) ?? slot?.cutoffTime ?? null,
        lateUntilTime: read(row.lateText, "Late until", timed, parseClockText),
        dueDate: read(row.dueText, "Due date", dated, parseDateText),
        earlyDays: read(row.earlyText, "Shows early", windowed, days),
        lateDays: read(row.lateDaysText, "Can finish late", windowed, days),
        staysOpen: read(row.staysOpenText, "Stays open until done", recurrence === null || canStayOpen(recurrence), (text) => YES_NO_WORDS[text.trim().toLowerCase()] ?? null),
        problems,
    }
}

/** Someone is audited by name, so only a sure match counts. The rest are listed for the reviewer to pick. */
const matchAuditPeople = <T extends MatchablePerson & { id: string }>(text: string, people: readonly T[], storeId?: string) => {
    const found = parseOptions(text).map((name) => ({ name, match: matchPerson(name, people, { storeId }) }))
    const sure = found.filter((f) => f.match.match && f.match.confidence === "exact")
    return { ids: [...new Set(sure.map((f) => f.match.match!.id))], unmatched: found.filter((f) => !sure.includes(f)).map((f) => f.name) }
}

export const groupKeyOf = (checklistName: string, recurrence: ChecklistRecurrence | null): string =>
    `${checklistName.trim().toLowerCase()}::${recurrence ?? ""}`

const SCHEDULE_FIELDS = ["opensTime", "cutoffTime", "lateUntilTime", "dueDate", "earlyDays", "lateDays", "staysOpen"] as const

export const buildGroupPreviews = (rows: CreateImportMatchedRow[]): CreateImportGroupPreview[] => {
    const groups = new Map<string, CreateImportGroupPreview>()
    for (const row of rows) {
        const key = groupKeyOf(row.raw.checklistName, row.recurrence)
        let group = groups.get(key)
        if (!group) {
            group = { key, checklistName: row.raw.checklistName, recurrence: row.recurrence, isAudit: false, rowIndexes: [], items: [], personIds: [], unmatchedPeople: [], storeIds: [], unmatchedStores: [], opensTime: null, cutoffTime: null, lateUntilTime: null, dueDate: null, earlyDays: null, lateDays: null, staysOpen: null, timeConflict: false, timeProblems: [] }
            groups.set(key, group)
        }
        group.rowIndexes.push(row.rowIndex)
        if (row.isAudit) group.isAudit = true

        if (row.raw.question.trim()) {
            const existingItem = group.items.find((i) => i.label.trim().toLowerCase() === row.raw.question.trim().toLowerCase())
            const isTeamCheck = row.answer === "AUDIT"
            const options = isTeamCheck || CHOICE_ANSWER_MODES.has(row.answer) ? row.options : []
            const auditUserIds = row.auditPeople?.ids ?? []
            if (!existingItem) {
                group.items.push({
                    label: row.raw.question.trim(), answer: row.answer, options, conflict: false,
                    ...(isTeamCheck ? { audit: { ...readAuditItems(options), auditUserIds } } : {}),
                })
            }
            else if (existingItem.answer !== row.answer || (options.length > 0 && existingItem.options.join("|") !== options.join("|"))) existingItem.conflict = true
            // The same team check repeated on more rows adds the people named there.
            else if (existingItem.audit) existingItem.audit.auditUserIds = [...new Set([...existingItem.audit.auditUserIds, ...auditUserIds])]
            if (isTeamCheck) group.unmatchedPeople.push(...(row.auditPeople?.unmatched ?? []).filter((name) => !group.unmatchedPeople.includes(name)))
        }

        if (row.raw.personName.trim()) {
            if (row.personId && !group.personIds.includes(row.personId)) group.personIds.push(row.personId)
            else if (!row.personId && !group.unmatchedPeople.includes(row.raw.personName)) group.unmatchedPeople.push(row.raw.personName)
        }

        if (row.raw.storeName.trim()) {
            if (row.storeId && !group.storeIds.includes(row.storeId)) group.storeIds.push(row.storeId)
            else if (!row.storeId && !group.unmatchedStores.includes(row.raw.storeName)) group.unmatchedStores.push(row.raw.storeName)
        }

        if (row.times) {
            for (const field of SCHEDULE_FIELDS) {
                const value = row.times[field]
                if (value === null) continue
                if (group[field] === null) Object.assign(group, { [field]: value })
                else if (group[field] !== value) group.timeConflict = true
            }
            for (const problem of row.times.problems) if (!group.timeProblems.includes(problem)) group.timeProblems.push(problem)
        }
    }
    return [...groups.values()]
}

/** A checklist with its own opening or closing time keeps exactly that; the rest take the batch times. No time means open all day. */
export const scheduleTimesFor = (group: Pick<CreateImportGroupInput, "recurrence" | "opensTime" | "cutoffTime" | "lateUntilTime">, schedule: Pick<CreateImportSchedule, "opensTime" | "cutoffTime" | "lateUntilTime">) => {
    if (!isTimedRecurrence(group.recurrence)) return { opensTime: undefined, cutoffTime: undefined, lateUntilTime: undefined }
    const own = group.opensTime || group.cutoffTime
    const { opensTime, cutoffTime } = own ? group : schedule
    if (sameOpenAndCloseProblem({ opensTime, cutoffTime })) throw AppError.badRequest("Opening and closing can't be the same time.")
    const wantedLate = group.lateUntilTime ?? (own ? undefined : schedule.lateUntilTime)
    const lateUntilTime = lateWindowProblem({ recurrence: group.recurrence, opensTime, cutoffTime, lateUntilTime: wantedLate }) ? undefined : wantedLate
    return { opensTime, cutoffTime, lateUntilTime }
}

const orgMidnightIso = (dayKey: string): string =>
    new Date(Date.parse(`${dayKey}T00:00:00.000Z`) - env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000).toISOString()

export const dueScheduleFor = (group: Pick<CreateImportGroupInput, "recurrence" | "dueDate" | "earlyDays" | "lateDays" | "staysOpen">, fallbackStart: string) => ({
    startDate: group.dueDate ? orgMidnightIso(group.dueDate) : fallbackStart,
    occurrenceDays: group.recurrence === "MONTHLY" && group.dueDate ? [Number(group.dueDate.slice(8, 10))] : undefined,
    earlyDays: group.earlyDays,
    lateDays: group.lateDays,
    staysOpen: group.staysOpen,
})

const shortRowList = (rows: readonly string[]) => `${rows.slice(0, 5).join(", ")}${rows.length > 5 ? ` and ${rows.length - 5} more` : ""}`

export const checklistCreateImportService = {
    async parseFile(buffer: Buffer, mimetype: string): Promise<{ rows: CreateImportRawRow[]; warnings: string[] }> {
        const { records, warnings } = await parseSheetRecords(buffer, mimetype)
        const rows = records
            .map((r, i) => buildRowFromRecord(r, i + 1))
            .filter((r): r is CreateImportRawRow => r !== null)
        return { rows: fillBlankCells(rows), warnings }
    },

    async matchRows(rawRows: CreateImportRawRow[]): Promise<CreateImportPreviewResult> {
        const names = [...new Set(rawRows.map((r) => r.checklistName.trim()).filter(Boolean))]
        const [allStores, allUsers, existing] = await Promise.all([
            db.select({ id: stores.id, name: stores.name }).from(stores),
            db.select({ id: users.id, email: users.email, firstName: users.firstName, lastName: users.lastName, storeId: users.storeId }).from(users).where(eq(users.isActive, true)),
            names.length
                ? db.selectDistinct({ name: checklistDefinitions.name }).from(checklistDefinitions).where(and(inArray(checklistDefinitions.name, names), isNull(checklistDefinitions.deletedAt)))
                : [],
        ])

        const people = allUsers.map(({ firstName, lastName, ...u }) => ({ ...u, name: personLabel({ firstName, lastName }) }))
        const unknownAnswers: string[] = []
        const unknownKinds: string[] = []
        const rows: CreateImportMatchedRow[] = rawRows.map((raw) => {
            const storeMatch = matchExactOrFuzzy(raw.storeName, allStores, (s) => s.name)
            const personMatch = matchPerson(raw.personName, people, { storeId: storeMatch.match?.id })

            const recurrence = parseRecurrenceText(raw.recurrenceText)
            const auditAnswer = readAuditAnswer(raw.answerText, !!raw.optionsText || !!raw.auditPeopleText)
            const answer = auditAnswer ?? readAnswerMode(raw.answerText)
            const kind = readIsAudit(raw.kindText)
            if (kind === null) unknownKinds.push(`row ${raw.rowIndex + 1} "${raw.kindText}"`)
            if (!answer) unknownAnswers.push(`row ${raw.rowIndex + 1} "${raw.answerText}"`)
            return {
                rowIndex: raw.rowIndex,
                raw: { checklistName: raw.checklistName, recurrenceText: raw.recurrenceText, question: raw.question, personName: raw.personName, storeName: raw.storeName },
                answer: answer ?? DEFAULT_ANSWER_MODE,
                answerUnknown: !answer,
                isAudit: !!kind || auditAnswer === "YES_NO",
                options: parseOptions(raw.optionsText),
                ...(answer === "AUDIT" ? { auditPeople: matchAuditPeople(raw.auditPeopleText, people, storeMatch.match?.id) } : {}),
                times: readRowTimes(raw, recurrence),
                recurrence,
                personId: personMatch.match?.id ?? null,
                personMatchConfidence: personMatch.confidence,
                storeId: storeMatch.match?.id ?? null,
                storeMatchConfidence: storeMatch.confidence,
            }
        })

        return {
            rows,
            groups: buildGroupPreviews(rows),
            existingNames: existing.map((d) => d.name.trim().toLowerCase()),
            stores: allStores,
            users: people.map(({ id, name, email }) => ({ id, name, email })),
            warnings: [
                ...(unknownAnswers.length ? [`Unknown type, set to Y/N + proof: ${shortRowList(unknownAnswers)}.`] : []),
                ...(unknownKinds.length ? [`Unknown kind, set to Checklist: ${shortRowList(unknownKinds)}.`] : []),
            ],
        }
    },

    async applyBatch(groups: CreateImportGroupInput[], schedule: CreateImportSchedule, user: AccessTokenPayload): Promise<CreateImportSummary> {
        if (!groups.length) throw AppError.badRequest("Nothing to create.")
        const startDate = schedule.startDate ?? new Date().toISOString()

        let created = 0
        const failed: CreateImportSummary["failed"] = []
        for (const [index, group] of groups.entries()) {
            try {
                const input: CreateChecklistDefinitionInput = {
                    name: group.name,
                    recurrence: group.recurrence,
                    scoringMode: group.isAudit ? "POINTS" : "RULE",
                    storeIds: group.storeIds,
                    assigneeIds: group.assigneeIds,
                    ...dueScheduleFor(group, startDate),
                    ...scheduleTimesFor(group, schedule),
                    responseMode: schedule.responseMode,
                    items: group.items.map((item, index) => ({
                        ...EMPTY_ITEM_DEFAULTS,
                        ...answerItemFields(item.answer, item.options),
                        ...(item.answer === "AUDIT" ? item.audit : {}),
                        label: item.label,
                        order: index,
                    })),
                }
                await checklistDefinitionService.create(input, user)
                created++
            } catch (err) {
                failed.push({ index, name: group.name, message: err instanceof AppError ? err.message : "Failed to create this checklist." })
            }
        }
        return { created, failed }
    },
}
