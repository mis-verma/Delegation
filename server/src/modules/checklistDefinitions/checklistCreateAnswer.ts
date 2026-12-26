// How one question in a bulk-created checklist is answered. Shared by the sheet template and the
// import so the two can never disagree about what a row means. Only types a sheet row can describe
// are here; Location, QR, Cash tally and Two signatures are added in the builder.
export const ANSWER_MODES = [
    "YES_PHOTO_NO_REMARKS",
    "YES_NO",
    "PASS_PHOTO_FAIL_REMARKS",
    "PASS_FAIL",
    "CHECKBOX",
    "PHOTO_ONLY",
    "VIDEO",
    "TEXT",
    "NUMBER",
    "RATING",
    "DATE_TIME",
    "SIGNATURE",
    "MULTIPLE_CHOICE",
    "DROPDOWN",
    "AUDIT",
] as const
export type AnswerMode = (typeof ANSWER_MODES)[number]

export const DEFAULT_ANSWER_MODE: AnswerMode = "YES_PHOTO_NO_REMARKS"

// The text a person picks in the sheet's Answer dropdown. The popup shows the same words.
export const ANSWER_MODE_TEXT: Record<AnswerMode, string> = {
    YES_PHOTO_NO_REMARKS: "Yes with photo, No with remarks",
    YES_NO: "Yes/No",
    PASS_PHOTO_FAIL_REMARKS: "Pass with photo, Fail with remarks",
    PASS_FAIL: "Pass/Fail",
    CHECKBOX: "Tick when done",
    PHOTO_ONLY: "Photo only",
    VIDEO: "Video",
    TEXT: "Text answer",
    NUMBER: "Number",
    RATING: "Rating 1 to 5",
    DATE_TIME: "Date & time",
    SIGNATURE: "Signature",
    MULTIPLE_CHOICE: "Multiple choice",
    DROPDOWN: "Dropdown",
    AUDIT: "Team check",
}

// What each type does, for the template's How to fill sheet.
export const ANSWER_MODE_HELP: Record<AnswerMode, string> = {
    YES_PHOTO_NO_REMARKS: "Yes or No. Yes asks for a photo, No asks for a remark. Used when Answer is empty.",
    YES_NO: "Yes or No, nothing else.",
    PASS_PHOTO_FAIL_REMARKS: "Pass or Fail. Pass asks for a photo, Fail asks for a remark.",
    PASS_FAIL: "Pass or Fail, for inspections.",
    CHECKBOX: "A tick when the task is done.",
    PHOTO_ONLY: "One photo as proof.",
    VIDEO: "One short video as proof.",
    TEXT: "A typed answer.",
    NUMBER: "A number, such as a reading or a count.",
    RATING: "Stars from 1 to 5.",
    DATE_TIME: "A date and time.",
    SIGNATURE: "A signature on screen.",
    MULTIPLE_CHOICE: "Pick one of a few options. Fill the Options column.",
    DROPDOWN: "Pick one from a longer list. Fill the Options column.",
    AUDIT: "Check a list of people one by one, such as their uniform. Fill the Options and Audit people columns.",
}

export const CHOICE_ANSWER_MODES: ReadonlySet<AnswerMode> = new Set(["MULTIPLE_CHOICE", "DROPDOWN"])

const normalise = (text: string) =>
    text.trim().toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()

const WORDS: [AnswerMode, string[]][] = [
    // "No" and friends come from old sheets whose "Photos Required" column meant no photo.
    ["YES_PHOTO_NO_REMARKS", ["", "yes with photo no with remarks", "yes photo no remarks", "yes no with photo", "yes no with photo and remark", "yes no with photo and remarks", "y n proof", "yes no proof", "y n with proof", "no", "n", "false", "0"]],
    ["YES_NO", ["yes no", "y n", "yesno"]],
    ["PASS_PHOTO_FAIL_REMARKS", ["pass with photo fail with remarks", "pass photo fail remarks", "pass fail proof", "pass fail with proof", "pass fail with photo", "pass fail with photo and remark", "pass fail with photo and remarks"]],
    ["PASS_FAIL", ["pass fail", "passfail", "pass or fail", "pass"]],
    ["CHECKBOX", ["tick when done", "tick", "checkbox", "check box", "tick box", "done"]],
    // "Yes" and friends come from old sheets whose "Photos Required" column meant a photo-only question.
    ["PHOTO_ONLY", ["photo only", "photos only", "photo", "photos", "yes", "y", "true", "1"]],
    ["VIDEO", ["video", "video upload", "video only"]],
    ["TEXT", ["text answer", "text", "text box", "textbox", "free text"]],
    ["NUMBER", ["number", "number entry", "numeric", "reading", "count"]],
    ["RATING", ["rating 1 to 5", "rating", "stars", "star rating"]],
    ["DATE_TIME", ["date and time", "date time", "datetime", "date"]],
    ["SIGNATURE", ["signature", "sign"]],
    ["MULTIPLE_CHOICE", ["multiple choice", "choice", "mcq"]],
    ["DROPDOWN", ["dropdown", "drop down"]],
    ["AUDIT", ["team check", "people check", "people audit", "uniform audit", "dress audit"]],
]

const LOOKUP = new Map<string, AnswerMode>()
for (const [mode, words] of WORDS) for (const w of words) LOOKUP.set(w, mode)
for (const mode of ANSWER_MODES) {
    LOOKUP.set(normalise(mode), mode)
    LOOKUP.set(normalise(ANSWER_MODE_TEXT[mode]), mode)
}

// null when the text is not a known type, so the review step can say which rows fell back.
export const readAnswerMode = (text: string): AnswerMode | null => LOOKUP.get(normalise(text)) ?? null

/**
 * "Audit" as an answer means a Yes/No worth one mark. Older sheets used it for a team check, which always came with
 * something to tick or someone to check.
 */
export const readAuditAnswer = (text: string, hasTeamSetup: boolean): AnswerMode | null => {
    if (normalise(text) !== "audit") return null
    return hasTeamSetup ? "AUDIT" : "YES_NO"
}

const KINDS: Record<string, boolean> = { audit: true, yes: true, checklist: false, no: false, "": false }

/** The sheet's Kind column: true for an audit, false for a checklist, null when the text is neither. */
export const readIsAudit = (text: string): boolean | null => KINDS[normalise(text)] ?? null

export const parseAnswerMode = (text: string): AnswerMode => readAnswerMode(text) ?? DEFAULT_ANSWER_MODE

// "Red | Green | Blue", one per line, or "Red, Green, Blue".
export const parseOptions = (text: string): string[] => {
    const parts = /[|;\n]/.test(text) ? text.split(/[|;\n]/) : text.split(/,(?![^()]*\))/)
    return [...new Set(parts.map((p) => p.trim()).filter(Boolean))].slice(0, 50)
}

/** A team check's Options are the things to tick for each person. A star marks one that fails the person when missed: "ID card | Name badge*". */
export const readAuditItems = (options: readonly string[]) => {
    const items = options.map((text) => ({ name: text.replace(/^\*+|\*+$/g, "").trim(), critical: /^\*|\*$/.test(text) })).filter((item) => item.name)
    return {
        accessories: [...new Set(items.map((item) => item.name))],
        criticalAccessories: [...new Set(items.filter((item) => item.critical).map((item) => item.name))],
    }
}

export const answerItemFields = (answer: AnswerMode, options: string[] = []) => {
    const base = { requiredImageCount: 0, yesActions: undefined, noActions: undefined, ratingScale: undefined, options: undefined }
    switch (answer) {
        case "YES_PHOTO_NO_REMARKS":
            return { ...base, itemType: "YES_NO" as const, yesActions: ["REQUIRE_PHOTO" as const], noActions: ["ASK_REASON" as const] }
        case "YES_NO": return { ...base, itemType: "YES_NO" as const }
        case "PASS_PHOTO_FAIL_REMARKS":
            return { ...base, itemType: "PASS_FAIL" as const, yesActions: ["REQUIRE_PHOTO" as const], noActions: ["ASK_REASON" as const] }
        case "PASS_FAIL": return { ...base, itemType: "PASS_FAIL" as const }
        case "CHECKBOX": return { ...base, itemType: "STANDARD" as const }
        case "PHOTO_ONLY": return { ...base, itemType: "STANDARD" as const, requiredImageCount: 1 }
        case "VIDEO": return { ...base, itemType: "VIDEO_UPLOAD" as const, requiredImageCount: 1 }
        case "TEXT": return { ...base, itemType: "TEXT_BOX" as const }
        case "NUMBER": return { ...base, itemType: "NUMBER_ENTRY" as const }
        case "RATING": return { ...base, itemType: "RATING" as const, ratingScale: 5 }
        case "DATE_TIME": return { ...base, itemType: "DATE_TIME" as const }
        case "SIGNATURE": return { ...base, itemType: "SIGNATURE" as const }
        case "MULTIPLE_CHOICE": return { ...base, itemType: "MULTIPLE_CHOICE" as const, options }
        case "DROPDOWN": return { ...base, itemType: "DROPDOWN" as const, options }
        case "AUDIT": return { ...base, itemType: "AUDIT" as const }
    }
}
