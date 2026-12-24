import { db } from "../../../../config/db.js"
import { users as usersTable, departments as departmentsTable } from "../../../../db/schema/index.js"
import { eq } from "drizzle-orm"
import type { RawExtraction } from "../schema.js"
import { personLabel } from "../../../../utils/orgMatch.js"
import { escapeRegex } from "../../../../utils/index.js"
import { DATE_HINT_PATTERN } from "../slotFilling.js"

const ISSUE_KEYWORDS = ["issue", "problem", "broken", "not working", "bug", "error", "fault", "complaint"]


export async function extractWithRules(rawInput: string, _referenceDate: Date): Promise<RawExtraction> {
    const lower = rawInput.toLocaleLowerCase();
    let confidence = 0.4;

    const [users, departments] = await Promise.all([
        db.select({ firstName: usersTable.firstName, lastName: usersTable.lastName }).from(usersTable).where(eq(usersTable.isActive, true)),
        db.select({ name: departmentsTable.name, shortName: departmentsTable.shortName }).from(departmentsTable).where(eq(departmentsTable.isActive, true)),

    ]);

    const says = (text: string) => new RegExp(`\\b${escapeRegex(text)}\\b`, "i").test(rawInput)

    // The full name when the message has it, so two people with one first name stay apart.
    const assigneeName = users.map(personLabel).find((name) => name && says(name))
        ?? users.find((u) => u.firstName && says(u.firstName))?.firstName
    if (assigneeName) confidence += 0.25;

    const named = departments.filter((d) => says(d.shortName))
    const department = named.find((d) => d.name.split(/ [·›] /).every(says))?.name ?? named[0]?.shortName
    if (department) confidence += 0.15;

    if (DATE_HINT_PATTERN.test(rawInput)) confidence += 0.15;

    const category = ISSUE_KEYWORDS.some((kw) => lower.includes(kw)) ? "issue" : "delegated_task"

    return {
        title: rawInput.trim(),
        context: "",
        assigneeName: assigneeName ?? "",
        department: department ?? "",
        dueDateISO: "",
        category,
        confidence: Math.min(confidence, 0.9),

    }

}