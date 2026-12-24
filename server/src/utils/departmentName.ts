const JOIN = " · "
/** Room for both in the 191-letter name column. */
export const MAX_DEPARTMENT_NAME = 100
export const MAX_STORE_NAME = 80

const SEPARATORS = "\\s\\-–—·|/,:"
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** The name people see where the store is not already on screen. */
export const fullDepartmentName = (shortName: string, storeName: string | null | undefined): string =>
    storeName ? `${shortName}${JOIN}${storeName}` : shortName

/** Takes the store back out of a typed name: "Accounts – Rohru", "Rohru - Accounts" and "Accounts (Rohru)" are all Accounts in Rohru. */
export const shortDepartmentName = (typed: string, storeName: string | null | undefined): string => {
    const name = typed.trim()
    if (!storeName) return name
    const store = escapeRegex(storeName.trim())
    const short = name
        .replace(new RegExp(`[${SEPARATORS}]+\\(?${store}\\)?$`, "i"), "")
        .replace(new RegExp(`^${store}[${SEPARATORS}]+`, "i"), "")
        .trim()
    return short || name
}
