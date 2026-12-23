type CellObject = { text?: unknown; richText?: { text: string }[]; result?: unknown }

/** The text of an Excel cell, whatever it holds: links and formatted text give their words, formulas their result. */
export const cellText = (value: unknown, dateText: (date: Date) => string): string => {
    if (value === null || value === undefined) return ""
    if (value instanceof Date) return dateText(value)
    if (typeof value !== "object") return String(value)
    const cell = value as CellObject
    if (Array.isArray(cell.richText)) return cell.richText.map((part) => part.text).join("")
    if (cell.result !== undefined) return cellText(cell.result, dateText)
    return cellText(cell.text, dateText)
}
