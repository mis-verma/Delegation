import ExcelJS from "exceljs"
import { db } from "../../config/db.js"
import { stores, users } from "../../db/schema/index.js"
import { ANSWER_MODES, ANSWER_MODE_HELP, ANSWER_MODE_TEXT } from "./checklistCreateAnswer.js"
import { MAX_EARLY_LATE_DAYS } from "../../db/schema/checklistDefinition.js"
import { defaultDayWindow } from "./dayWindow.js"

// The popup's paste box shows these same columns in this order; keep the two in step.
const HEADERS = ["Checklist Name", "Type", "Kind", "Question", "Answer", "Options", "Audit people", "Person", "Store", "Time Slot", "Late until", "Due date", "Shows early (days)", "Can finish late (days)", "Stays open until done"] as const
const RECURRENCES = ["Daily", "Weekly", "Monthly", "Quarterly", "Yearly", "One time"]
// The default comes first: most questions are a Yes/No with a photo on Yes and a remark on No.
const ANSWER_CHOICES = ANSWER_MODES.map((m) => ANSWER_MODE_TEXT[m])

const HOW_TO_FILL: [string, string][] = [
    ["Checklist Name", "Required. Rows with the same Checklist Name and Type become one checklist; an empty name takes the one above it. Give several people the same name to share one checklist between them."],
    ["Type", "Required. How often it runs: Daily, Weekly, Monthly, Quarterly, Yearly or One time. Enough on the first row of a checklist."],
    ["Kind", "Optional. Checklist or Audit; empty means Checklist. In an audit every Yes is 1 mark and every No is 0. It shows its own score and is not counted in the checklist scores. A monthly audit has no fixed date and stays open until it is done; a weekly one is due on one day. Enough on the first row."],
    ["Question", "Required. One task or question per row, exactly as it should appear on the checklist."],
    ["Answer", `Optional. The question type, picked from the list. Empty means "${ANSWER_MODE_TEXT.YES_PHOTO_NO_REMARKS}". The types are listed below.`],
    ["Options", "Only for Multiple choice, Dropdown and Team check. For a choice, at least two, separated by | (for example: Clean | Dirty | Not checked). For a Team check, the things to tick for each person; a star makes one critical (for example: ID card | Name badge*)."],
    ["Audit people", "Only for Team check. The people who get checked, by email or full name, separated by |. You can also pick them after uploading, with different lists for women, men and dress types."],
    ["Person", "Required. Who should fill it in. Type their email or full name. Add more rows with the same Checklist Name to add more people."],
    ["Store", "Required. The store this checklist runs at. Add more rows with the same Checklist Name to add more stores."],
    ["Time Slot", "Optional. Daily and one-time checklists only. When it opens and closes, for example 9:00 AM - 11:00 AM. Empty uses the times you pick after uploading."],
    ["Late until", "Optional. Goes with a Time Slot. Staff can still fill it until this time, and it counts as late. For example 11:30 AM. Empty means no late window."],
    ["Due date", "Optional. Not used for daily checklists. The first date it is due, for example 07/01/2027 (day/month/year). Weekly repeats on that weekday, Monthly on that date every month (the last day in shorter months), Quarterly every 3 months and Yearly every year from it. Empty uses the start date you pick after uploading."],
    ["Shows early (days)", `Optional. Weekly, monthly, quarterly and yearly only. How many days before the due date it appears on the team's list and can be filled. Empty means ${defaultDayWindow("WEEKLY").earlyDays} for weekly and ${defaultDayWindow("MONTHLY").earlyDays} for the rest.`],
    ["Can finish late (days)", `Optional. Weekly, monthly, quarterly and yearly only. How many days after the due date it can still be finished. It then counts as filled late. Empty means ${defaultDayWindow("WEEKLY").lateDays} for weekly and ${defaultDayWindow("MONTHLY").lateDays} for the rest; 0 closes it at the end of the due date.`],
    ["Stays open until done", "Optional. Weekly and monthly only. Yes means there is no fixed day: it opens every Monday (or on the 1st), can be filled any day, and stays open until it is submitted. The next one opens the following Monday (or the 1st). The Due date, Shows early and Can finish late columns are then not used."],
]

export const buildChecklistCreateImportTemplate = async (): Promise<Buffer> => {
    const [allStores, allUsers] = await Promise.all([
        db.select({ name: stores.name }).from(stores),
        db.select({ email: users.email, firstName: users.firstName, lastName: users.lastName }).from(users),
    ])

    const people = allUsers.map((u) => `${`${u.firstName} ${u.lastName ?? ""}`.trim()} (${u.email})`)
    const lists: string[][] = [
        RECURRENCES,
        ANSWER_CHOICES,
        people,
        allStores.map((s) => s.name),
        ["Yes", "No"],
        ["Checklist", "Audit"],
    ]

    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet("Checklists", { views: [{ state: "frozen", ySplit: 1 }] })
    const how = workbook.addWorksheet("How to fill")
    const listSheet = workbook.addWorksheet("Lists", { state: "hidden" })

    sheet.addRow([...HEADERS])
    const header = sheet.getRow(1)
    header.height = 24
    header.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } }
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF003860" } }
        cell.alignment = { vertical: "middle" }
    })
    const widths = [28, 12, 12, 46, 30, 28, 34, 34, 20, 24, 14, 14, 18, 22, 22]
    widths.forEach((w, i) => { sheet.getColumn(i + 1).width = w })

    lists.forEach((values, col) => {
        values.forEach((v, row) => { listSheet.getCell(row + 2, col + 1).value = v })
    })

    const rule = (listIndex: number, title: string) => {
        const letter = String.fromCharCode("A".charCodeAt(0) + listIndex)
        const end = Math.max((lists[listIndex]?.length ?? 0) + 1, 2)
        return {
            type: "list" as const,
            allowBlank: true,
            formulae: [`Lists!$${letter}$2:$${letter}$${end}`],
            showErrorMessage: true,
            errorStyle: "warning" as const,
            errorTitle: title,
            error: "That is not on the list. It will be matched to the closest name, so please check it in the review step.",
        }
    }
    const dayRule = (title: string) => ({
        type: "whole" as const,
        operator: "between" as const,
        allowBlank: true,
        formulae: [0, MAX_EARLY_LATE_DAYS],
        showErrorMessage: true,
        errorStyle: "stop" as const,
        errorTitle: title,
        error: `Enter a whole number of days from 0 to ${MAX_EARLY_LATE_DAYS}.`,
    })
    const column = (name: (typeof HEADERS)[number]) => HEADERS.indexOf(name) + 1
    const FIRST_ROW = 2
    const LAST_ROW = 601
    for (let row = FIRST_ROW; row <= LAST_ROW; row++) {
        sheet.getCell(row, column("Type")).dataValidation = rule(0, "Type")
        sheet.getCell(row, column("Kind")).dataValidation = rule(5, "Kind")
        sheet.getCell(row, column("Answer")).dataValidation = rule(1, "Answer")
        sheet.getCell(row, column("Person")).dataValidation = rule(2, "Person")
        sheet.getCell(row, column("Store")).dataValidation = rule(3, "Store")
        // Text, so Excel keeps "9-6" as typed instead of making it 9 June.
        sheet.getCell(row, column("Time Slot")).numFmt = "@"
        sheet.getCell(row, column("Late until")).numFmt = "h:mm AM/PM"
        sheet.getCell(row, column("Due date")).numFmt = "dd/mm/yyyy"
        sheet.getCell(row, column("Shows early (days)")).dataValidation = dayRule("Shows early")
        sheet.getCell(row, column("Can finish late (days)")).dataValidation = dayRule("Can finish late")
        sheet.getCell(row, column("Stays open until done")).dataValidation = rule(4, "Stays open until done")
    }

    how.getColumn(1).width = 32
    how.getColumn(2).width = 100
    how.addRow(["How to fill this sheet"]).font = { bold: true, size: 14 }
    how.addRow([])
    how.addRow(["One row per question per person. To share one checklist between several people, repeat the same Checklist Name and Type on each of their rows. Fill the Checklists sheet from row 2, then upload the file. You get a review screen before anything is created."])
    how.addRow([])
    for (const [name, help] of HOW_TO_FILL) {
        const row = how.addRow([name, help])
        row.getCell(1).font = { bold: true }
    }
    how.addRow([])
    how.addRow(["Question types", "What to pick in the Answer column"]).font = { bold: true }
    for (const mode of ANSWER_MODES) {
        const row = how.addRow([ANSWER_MODE_TEXT[mode], ANSWER_MODE_HELP[mode]])
        row.getCell(1).font = { bold: true }
    }
    how.addRow(["Not in the sheet", "Location, QR / barcode, Cash tally and Two signatures need extra setup. Add them in the checklist builder after the import."])
    how.getRow(3).getCell(1).alignment = { wrapText: true }
    how.mergeCells("A3:B3")
    how.getRow(3).height = 48

    return Buffer.from(await workbook.xlsx.writeBuffer())
}
