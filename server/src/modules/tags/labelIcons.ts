/** Icons a label can carry. The app draws them by the same keys in client/src/lib/labelIcons.ts. */
export const LABEL_ICON_KEYS = [
    "tag", "star", "flag", "bell", "alert", "flame", "zap", "lightbulb", "wrench", "hammer", "plug", "monitor", "camera", "wifi", "phone",
    "message", "mail", "users", "user", "store", "building", "truck", "package", "cart", "gem", "crown", "gift", "megaphone",
    "rupee", "receipt", "card", "calculator", "file", "clipboard", "chart", "calendar", "clock", "plane", "car", "map",
    "key", "lock", "shield", "sparkles", "brush", "droplet", "coffee", "heart",
] as const

export type LabelIconKey = (typeof LABEL_ICON_KEYS)[number]
