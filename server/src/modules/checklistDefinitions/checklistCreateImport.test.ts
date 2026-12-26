import { describe, expect, it } from "vitest"
import { buildGroupPreviews, dueScheduleFor, fillBlankCells, groupKeyOf, parseRecurrenceText, readRowTimes, scheduleTimesFor, type CreateImportMatchedRow, type CreateImportRawRow } from "./checklistCreateImport.service.js"
import { ANSWER_MODES, ANSWER_MODE_TEXT, answerItemFields, parseAnswerMode, parseOptions, readAnswerMode, readAuditAnswer, readAuditItems, readIsAudit, type AnswerMode } from "./checklistCreateAnswer.js"
import { checklistCreateImportPublishSchema } from "./checklistCreateImport.validation.js"

const row = (over: Partial<CreateImportMatchedRow["raw"]> & { rowIndex: number; answer?: AnswerMode; options?: string[]; auditPeople?: CreateImportMatchedRow["auditPeople"]; isAudit?: boolean; personId?: string | null; storeId?: string | null }): CreateImportMatchedRow => ({
    rowIndex: over.rowIndex,
    raw: {
        checklistName: over.checklistName ?? "Stock & Tagging",
        recurrenceText: over.recurrenceText ?? "Daily",
        question: over.question ?? "In-transit stock age checked",
        personName: over.personName ?? "Sandeep Rahi",
        storeName: over.storeName ?? "Solan",
    },
    answer: over.answer ?? "YES_PHOTO_NO_REMARKS",
    options: over.options ?? [],
    auditPeople: over.auditPeople,
    isAudit: over.isAudit,
    recurrence: parseRecurrenceText(over.recurrenceText ?? "Daily"),
    personId: over.personId === undefined ? "u1" : over.personId,
    personMatchConfidence: over.personId === null ? "none" : "exact",
    storeId: over.storeId === undefined ? "s1" : over.storeId,
    storeMatchConfidence: over.storeId === null ? "none" : "exact",
})

describe("answer modes", () => {
    it("reads the sheet's answer text, defaulting to Yes/No with photo and remarks", () => {
        expect(parseAnswerMode("Photo only")).toBe("PHOTO_ONLY")
        expect(parseAnswerMode("  photo  ")).toBe("PHOTO_ONLY")
        expect(parseAnswerMode("Yes")).toBe("PHOTO_ONLY")
        expect(parseAnswerMode("Yes with photo, No with remarks")).toBe("YES_PHOTO_NO_REMARKS")
        expect(parseAnswerMode("")).toBe("YES_PHOTO_NO_REMARKS")
        expect(parseAnswerMode("No")).toBe("YES_PHOTO_NO_REMARKS")
    })

    it("maps photo-only to a single photo input and Yes/No to photo-on-Yes and remark-on-No", () => {
        expect(answerItemFields("PHOTO_ONLY")).toMatchObject({ itemType: "STANDARD", requiredImageCount: 1 })
        expect(answerItemFields("YES_PHOTO_NO_REMARKS")).toMatchObject({
            itemType: "YES_NO",
            requiredImageCount: 0,
            yesActions: ["REQUIRE_PHOTO"],
            noActions: ["ASK_REASON"],
        })
    })
})

describe("question types", () => {
    it("reads every dropdown text back to its own type", () => {
        for (const mode of ANSWER_MODES) expect(readAnswerMode(ANSWER_MODE_TEXT[mode])).toBe(mode)
    })

    it("reads common spellings", () => {
        expect(parseAnswerMode("yes / no")).toBe("YES_NO")
        expect(parseAnswerMode("PASS_FAIL")).toBe("PASS_FAIL")
        expect(parseAnswerMode("Pass-Fail")).toBe("PASS_FAIL")
        expect(parseAnswerMode("tick")).toBe("CHECKBOX")
        expect(parseAnswerMode("Date and time")).toBe("DATE_TIME")
        expect(parseAnswerMode("drop down")).toBe("DROPDOWN")
    })

    it("reads the popup's short labels", () => {
        const short: [string, string][] = [["Y/N + proof", "YES_PHOTO_NO_REMARKS"], ["Y/N", "YES_NO"], ["Pass/Fail + proof", "PASS_PHOTO_FAIL_REMARKS"], ["Pass/Fail", "PASS_FAIL"], ["Tick", "CHECKBOX"], ["Photo", "PHOTO_ONLY"], ["Text", "TEXT"], ["Date", "DATE_TIME"], ["Sign", "SIGNATURE"], ["Choice", "MULTIPLE_CHOICE"], ["Rating", "RATING"]]
        for (const [text, mode] of short) expect(readAnswerMode(text)).toBe(mode)
    })

    it("flags unknown text but falls back to the default", () => {
        expect(readAnswerMode("banana")).toBeNull()
        expect(parseAnswerMode("banana")).toBe("YES_PHOTO_NO_REMARKS")
        expect(readAnswerMode("")).toBe("YES_PHOTO_NO_REMARKS")
    })

    it("maps each type to the builder's item fields", () => {
        expect(answerItemFields("YES_NO")).toMatchObject({ itemType: "YES_NO", yesActions: undefined, noActions: undefined })
        expect(answerItemFields("PASS_FAIL")).toMatchObject({ itemType: "PASS_FAIL", yesActions: undefined, noActions: undefined })
        expect(answerItemFields("PASS_PHOTO_FAIL_REMARKS")).toMatchObject({ itemType: "PASS_FAIL", yesActions: ["REQUIRE_PHOTO"], noActions: ["ASK_REASON"] })
        expect(answerItemFields("CHECKBOX")).toMatchObject({ itemType: "STANDARD", requiredImageCount: 0 })
        expect(answerItemFields("VIDEO")).toMatchObject({ itemType: "VIDEO_UPLOAD", requiredImageCount: 1 })
        expect(answerItemFields("RATING")).toMatchObject({ itemType: "RATING", ratingScale: 5 })
        expect(answerItemFields("DROPDOWN", ["A", "B"])).toMatchObject({ itemType: "DROPDOWN", options: ["A", "B"] })
    })

    it("splits options on | or new lines, else on commas", () => {
        expect(parseOptions("Clean | Dirty | Clean")).toEqual(["Clean", "Dirty"])
        expect(parseOptions("Red, Green")).toEqual(["Red", "Green"])
        expect(parseOptions("1,000 | 2,000")).toEqual(["1,000", "2,000"])
        expect(parseOptions("")).toEqual([])
    })

    it("keeps options on choice questions and marks a mismatch between rows", () => {
        const [group] = buildGroupPreviews([
            row({ rowIndex: 1, answer: "DROPDOWN", options: ["A", "B"] }),
            row({ rowIndex: 2, answer: "DROPDOWN", options: ["A", "C"], personId: "u2" }),
        ])
        expect(group!.items).toEqual([{ label: "In-transit stock age checked", answer: "DROPDOWN", options: ["A", "B"], conflict: true }])
    })
})

describe("reading the Type column", () => {
    it("reads the plain recurrence words, any case", () => {
        expect(parseRecurrenceText("Daily")).toBe("DAILY")
        expect(parseRecurrenceText("weekly")).toBe("WEEKLY")
        expect(parseRecurrenceText("MONTHLY")).toBe("MONTHLY")
    })

    it("reads the enum's own names too", () => {
        expect(parseRecurrenceText("TWICE_WEEKLY")).toBe("TWICE_WEEKLY")
        expect(parseRecurrenceText("one_time")).toBe("ONE_TIME")
    })

    it("reads the friendlier aliases", () => {
        expect(parseRecurrenceText("Twice a week")).toBe("TWICE_WEEKLY")
        expect(parseRecurrenceText("Annual")).toBe("YEARLY")
        expect(parseRecurrenceText("Once")).toBe("ONE_TIME")
    })

    it("gives up on nonsense or blank text", () => {
        expect(parseRecurrenceText("")).toBeNull()
        expect(parseRecurrenceText("Fortnightly")).toBeNull()
    })
})

describe("grouping rows into checklists", () => {
    it("keeps one checklist name under one type as a single group", () => {
        const rows = [row({ rowIndex: 1 }), row({ rowIndex: 2, question: "Daily counting of HO locations done" })]
        const groups = buildGroupPreviews(rows)
        expect(groups).toHaveLength(1)
        expect(groups[0]!.items.map((i) => i.label)).toEqual(["In-transit stock age checked", "Daily counting of HO locations done"])
    })

    it("splits the same checklist name into separate groups per type", () => {
        const rows = [row({ rowIndex: 1, recurrenceText: "Daily" }), row({ rowIndex: 2, recurrenceText: "Weekly" })]
        expect(buildGroupPreviews(rows)).toHaveLength(2)
    })

    it("treats checklist names as the same group regardless of case or spacing", () => {
        const rows = [row({ rowIndex: 1, checklistName: "Stock & Tagging" }), row({ rowIndex: 2, checklistName: "  stock & tagging  " })]
        expect(buildGroupPreviews(rows)).toHaveLength(1)
    })

    it("shares one checklist across several people and stores", () => {
        const rows = [
            row({ rowIndex: 1, personName: "Sandeep Rahi", personId: "u1", storeName: "Solan", storeId: "s1" }),
            row({ rowIndex: 2, personName: "Ranveer", personId: "u2", storeName: "Rohru", storeId: "s2" }),
        ]
        const [group] = buildGroupPreviews(rows)
        expect(group!.personIds.sort()).toEqual(["u1", "u2"])
        expect(group!.storeIds.sort()).toEqual(["s1", "s2"])
    })

    it("dedupes the exact same question appearing on more than one row", () => {
        const rows = [row({ rowIndex: 1, question: "Same task" }), row({ rowIndex: 2, question: "same task", personId: "u2" })]
        const [group] = buildGroupPreviews(rows)
        expect(group!.items).toHaveLength(1)
    })

    it("flags a question whose answer type disagrees between rows", () => {
        const rows = [row({ rowIndex: 1, question: "Same task", answer: "PHOTO_ONLY" }), row({ rowIndex: 2, question: "Same task", answer: "YES_PHOTO_NO_REMARKS" })]
        const [group] = buildGroupPreviews(rows)
        expect(group!.items).toHaveLength(1)
        expect(group!.items[0]!.conflict).toBe(true)
    })

    it("lists a person or store it could not match by name, without losing the row", () => {
        const rows = [row({ rowIndex: 1, personName: "Someone New", personId: null, storeName: "Nowhere", storeId: null })]
        const [group] = buildGroupPreviews(rows)
        expect(group!.personIds).toEqual([])
        expect(group!.unmatchedPeople).toEqual(["Someone New"])
        expect(group!.unmatchedStores).toEqual(["Nowhere"])
    })

    it("keeps checklists with no recognised type as their own group, not merged with a typed one", () => {
        const rows = [row({ rowIndex: 1, recurrenceText: "Daily" }), row({ rowIndex: 2, recurrenceText: "Not a real type" })]
        expect(buildGroupPreviews(rows)).toHaveLength(2)
        expect(groupKeyOf("Stock & Tagging", null)).not.toBe(groupKeyOf("Stock & Tagging", "DAILY"))
    })
})

const NO_SCHEDULE_TEXT = { opensText: "", closesText: "", lateText: "", slotText: "", dueText: "", earlyText: "", lateDaysText: "", staysOpenText: "" }
const NO_DUE = { dueDate: null, earlyDays: null, lateDays: null, staysOpen: null }

describe("times from the sheet", () => {
    it("reads Opens/Closes columns and a time slot column", () => {
        expect(readRowTimes({ ...NO_SCHEDULE_TEXT, opensText: "9:30 AM", closesText: "6:30 PM", lateText: "9 PM" }))
            .toEqual({ opensTime: "09:30", cutoffTime: "18:30", lateUntilTime: "21:00", ...NO_DUE, problems: [] })
        expect(readRowTimes({ ...NO_SCHEDULE_TEXT, slotText: "9:30 AM – 6:30 PM" }))
            .toEqual({ opensTime: "09:30", cutoffTime: "18:30", lateUntilTime: null, ...NO_DUE, problems: [] })
    })

    it("lists a time it could not read instead of guessing", () => {
        expect(readRowTimes({ ...NO_SCHEDULE_TEXT, closesText: "evening" }).problems).toEqual(['Closes "evening"'])
    })

    it("only reports a column the checklist uses", () => {
        const unreadable = { ...NO_SCHEDULE_TEXT, slotText: "evening", dueText: "soon", earlyText: "few" }
        expect(readRowTimes(unreadable, "DAILY").problems).toEqual(['Time slot "evening"'])
        expect(readRowTimes(unreadable, "WEEKLY").problems).toEqual(['Due date "soon"', 'Shows early "few"'])
        expect(readRowTimes(unreadable, "ONE_TIME").problems).toEqual(['Time slot "evening"', 'Due date "soon"'])
        expect(readRowTimes(unreadable, null).problems).toHaveLength(3)
    })

    it("reads the due date and the early and late days", () => {
        expect(readRowTimes({ ...NO_SCHEDULE_TEXT, dueText: "07/01/2027", earlyText: "5", lateDaysText: "5 days" }))
            .toMatchObject({ dueDate: "2027-01-07", earlyDays: 5, lateDays: 5, problems: [] })
        expect(readRowTimes({ ...NO_SCHEDULE_TEXT, dueText: "2027-03-31T00:00:00.000Z" }).dueDate).toBe("2027-03-31")
        expect(readRowTimes({ ...NO_SCHEDULE_TEXT, dueText: "15 Jun 2027" }).dueDate).toBe("2027-06-15")
    })

    it("reads whether it stays open, where that applies", () => {
        const stays = (staysOpenText: string, recurrence: "WEEKLY" | "DAILY") => readRowTimes({ ...NO_SCHEDULE_TEXT, staysOpenText }, recurrence)
        expect(stays("Yes", "WEEKLY").staysOpen).toBe(true)
        expect(stays("no", "WEEKLY").staysOpen).toBe(false)
        expect(stays("maybe", "WEEKLY").problems).toEqual(['Stays open until done "maybe"'])
        expect(stays("maybe", "DAILY").problems).toEqual([])
    })

    it("lists a due date or day count it could not read", () => {
        expect(readRowTimes({ ...NO_SCHEDULE_TEXT, dueText: "31/02/2027", earlyText: "soon", lateDaysText: "45" }).problems)
            .toEqual(['Due date "31/02/2027"', 'Shows early "soon"', 'Can finish late "45"'])
    })

    it("keeps a zero day count instead of treating it as empty", () => {
        const a = { ...row({ rowIndex: 1 }), times: { opensTime: null, cutoffTime: null, lateUntilTime: null, ...NO_DUE, lateDays: 0, problems: [] } }
        const [group] = buildGroupPreviews([a])
        expect(group!.lateDays).toBe(0)
    })

    it("flags rows of one checklist that disagree on time", () => {
        const a = { ...row({ rowIndex: 1 }), times: { opensTime: "09:30", cutoffTime: "18:30", lateUntilTime: null, ...NO_DUE, problems: [] } }
        const b = { ...row({ rowIndex: 2, question: "Other" }), times: { opensTime: "09:30", cutoffTime: "17:00", lateUntilTime: null, ...NO_DUE, problems: [] } }
        const [group] = buildGroupPreviews([a, b])
        expect(group!.cutoffTime).toBe("18:30")
        expect(group!.timeConflict).toBe(true)
    })
})

describe("times used when creating", () => {
    const batch = { opensTime: "10:00", cutoffTime: "19:00", lateUntilTime: "21:00" }

    it("never makes up a time: none given means open all day", () => {
        expect(scheduleTimesFor({ recurrence: "DAILY" }, {})).toEqual({ opensTime: undefined, cutoffTime: undefined, lateUntilTime: undefined })
        expect(scheduleTimesFor({ recurrence: "DAILY" }, { opensTime: "09:30" }).cutoffTime).toBeUndefined()
    })

    it("uses the batch times only for a checklist with no time of its own", () => {
        expect(scheduleTimesFor({ recurrence: "DAILY" }, batch)).toEqual(batch)
        expect(scheduleTimesFor({ recurrence: "DAILY", opensTime: "09:30", cutoffTime: "23:30" }, batch))
            .toEqual({ opensTime: "09:30", cutoffTime: "23:30", lateUntilTime: undefined })
        expect(scheduleTimesFor({ recurrence: "ONE_TIME", cutoffTime: "17:00", lateUntilTime: "18:00" }, batch))
            .toEqual({ opensTime: undefined, cutoffTime: "17:00", lateUntilTime: "18:00" })
    })

    it("drops a late window that would not be valid instead of failing", () => {
        expect(scheduleTimesFor({ recurrence: "DAILY" }, { ...batch, cutoffTime: "23:00" }).lateUntilTime).toBeUndefined()
    })

    it("uses the sheet's due date as the start, and its day of the month for monthly checklists", () => {
        expect(dueScheduleFor({ recurrence: "MONTHLY", dueDate: "2027-01-07", earlyDays: 5, lateDays: 5 }, "fallback"))
            .toEqual({ startDate: "2027-01-06T18:30:00.000Z", occurrenceDays: [7], earlyDays: 5, lateDays: 5 })
        expect(dueScheduleFor({ recurrence: "QUARTERLY", dueDate: "2027-07-31" }, "fallback").occurrenceDays).toBeUndefined()
        expect(dueScheduleFor({ recurrence: "WEEKLY" }, "fallback").startDate).toBe("fallback")
    })

    it("never sets times on weekly or monthly checklists", () => {
        expect(scheduleTimesFor({ recurrence: "WEEKLY", cutoffTime: "17:00" }, {})).toEqual({ opensTime: undefined, cutoffTime: undefined, lateUntilTime: undefined })
    })
})

describe("cells left empty under a checklist's first row", () => {
    const raw = (checklistName: string, recurrenceText: string) => ({ checklistName, recurrenceText }) as CreateImportRawRow
    const filled = (...rows: CreateImportRawRow[]) => fillBlankCells(rows).map((r) => [r.checklistName, r.recurrenceText])

    it("take the name above and the type that checklist already has", () => {
        expect(filled(raw("Opening", "Daily"), raw("", ""), raw("GST", "Monthly"), raw("opening", ""), raw("", "")))
            .toEqual([["Opening", "Daily"], ["Opening", "Daily"], ["GST", "Monthly"], ["opening", "Daily"], ["opening", "Daily"]])
    })

    it("never borrow another checklist's type, or a name from below", () => {
        expect(filled(raw("", "Daily"), raw("Opening", "Daily"), raw("GST", ""))).toEqual([["", "Daily"], ["Opening", "Daily"], ["GST", ""]])
    })
})

describe("audits in the sheet", () => {
    it("reads the answer Audit as a Yes/No with a mark, unless it names items or people to check", () => {
        expect(readAuditAnswer("Audit", false)).toBe("YES_NO")
        expect(readAuditAnswer(" audit ", true)).toBe("AUDIT")
        expect(readAuditAnswer("Yes/No", false)).toBeNull()
        expect(readAnswerMode("Team check")).toBe("AUDIT")
    })

    it("reads the Kind column", () => {
        expect(["Audit", "checklist", "", "weekly"].map(readIsAudit)).toEqual([true, false, false, null])
    })

    it("makes the whole checklist an audit when one of its rows is", () => {
        const [group] = buildGroupPreviews([row({ rowIndex: 1 }), row({ rowIndex: 2, question: "Lights off", isAudit: true })])
        expect(group).toMatchObject({ isAudit: true, items: [{ answer: "YES_PHOTO_NO_REMARKS" }, { label: "Lights off" }] })
        expect(buildGroupPreviews([row({ rowIndex: 1 })])[0]!.isAudit).toBe(false)
    })
})

describe("team check rows", () => {
    const audit = (rowIndex: number, auditPeople: CreateImportMatchedRow["auditPeople"], options: string[] = []) => row({ rowIndex, question: "Uniform", answer: "AUDIT", options, auditPeople })

    it("reads a star as critical and keeps a comma inside brackets", () => {
        expect(readAuditItems(parseOptions("ID card, Shoes (black, polished)*, *"))).toEqual({
            accessories: ["ID card", "Shoes (black, polished)"],
            criticalAccessories: ["Shoes (black, polished)"],
        })
    })

    it("adds the people of repeated rows, and lists the names that matched no one", () => {
        const [group] = buildGroupPreviews([
            audit(1, { ids: ["u1"], unmatched: ["Asha S"] }, ["ID card", "Tie*"]),
            audit(2, { ids: ["u2", "u1"], unmatched: ["Asha S"] }),
        ])
        expect(group!.items).toEqual([{
            label: "Uniform", answer: "AUDIT", options: ["ID card", "Tie*"], conflict: false,
            audit: { accessories: ["ID card", "Tie"], criticalAccessories: ["Tie"], auditUserIds: ["u1", "u2"] },
        }])
        expect(group!.unmatchedPeople).toEqual(["Asha S"])
    })

    it("needs people, and tidies the lists it is sent", () => {
        const publish = (setup?: object) => checklistCreateImportPublishSchema.safeParse({
            groups: [{ name: "Opening", recurrence: "DAILY", storeIds: ["s1"], assigneeIds: ["u1"], items: [{ label: "Uniform", answer: "AUDIT", audit: setup }] }],
        })
        expect(publish().success).toBe(false)
        expect(publish({ auditUserIds: [] }).success).toBe(false)
        expect(publish({ auditUserIds: ["u1"], accessories: ["x".repeat(192)] }).success).toBe(false)
        expect(publish({ auditUserIds: ["u1"], accessories: [" Tie ", "Tie", " "] }).data?.groups[0]!.items[0]!.audit?.accessories).toEqual(["Tie"])
    })
})
