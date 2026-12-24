const JOIN = " · "
const INSIDE = " › "
/** Room for both in the 191-letter name column. */
export const MAX_DEPARTMENT_NAME = 100
export const MAX_STORE_NAME = 80
/** What is left for a sub-department and its parent, so renaming the store later always fits. */
const MAX_NESTED_NAME = 191 - MAX_STORE_NAME - JOIN.length

const SEPARATORS = "\\s\\-–—·›|/,:"
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const nested = (shortName: string, parentName: string | null | undefined) => (parentName ? `${parentName}${INSIDE}${shortName}` : shortName)

export const fitsInName = (shortName: string, parentName?: string | null): boolean => nested(shortName, parentName).length <= MAX_NESTED_NAME

/** The name people see where the store is not already on screen. */
export const fullDepartmentName = (shortName: string, storeName: string | null | undefined, parentName?: string | null): string =>
    storeName ? `${nested(shortName, parentName)}${JOIN}${storeName}` : nested(shortName, parentName)

/** Takes the store and the department around it back out of a typed name: "Accounts – Rohru", "Rohru - Accounts" and "Accounts (Rohru)" are all Accounts in Rohru. */
export const shortDepartmentName = (typed: string, storeName: string | null | undefined): string => {
    const name = typed.slice(typed.lastIndexOf(INSIDE.trim()) + 1).trim()
    if (!storeName) return name
    const store = escapeRegex(storeName.trim())
    const short = name
        .replace(new RegExp(`[${SEPARATORS}]+\\(?${store}\\)?$`, "i"), "")
        .replace(new RegExp(`^${store}[${SEPARATORS}]+`, "i"), "")
        .trim()
    return short || name
}
