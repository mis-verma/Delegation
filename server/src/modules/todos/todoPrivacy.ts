import type { TodoSummaryRow } from "./todo.service.js"

/** To-dos belong to one person. An admin previewing that person's account gets none of them, not even the counts. */
export const PRIVATE_TODO_SUMMARY: TodoSummaryRow = { total: 0, pending: 0, newToday: 0, due: 0, overdue: 0, completed: 0 }

/** These alerts quote the to-do's own text, so a preview leaves them out too. */
export const TODO_NOTICE_TYPES = ["TODO_DUE_SOON", "TODO_OVERDUE"] as const
