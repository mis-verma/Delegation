import type { CONVERSATION_SLOTS } from "../../../db/schema/task.js"
import { resolvePeopleAndDepartment, whichOneQuestion } from "./providers/task.ai.service.js"
import { resolveDueDateLocally, resolvePriorityAnswer } from "./slotFilling.js"

type ConversationSlot = (typeof CONVERSATION_SLOTS)[number]

export interface ConversationDraftLike {
    title: string
    context: string
    category: "issue" | "delegated_task"
    priority: "low" | "medium" | "high"
    dueDate: Date | null
    assigneeId: string | null
    assigneeName: string
    departmentId: string | null
    departmentName: string
    rawInput: string
    inputMode: "voice" | "text"
    confidence: number | null
    wonBy: string | null
}

type SlotContext = { rankFallbackPriority: "low" | "medium" | "high"; senderStoreId?: string | null }
/** `askAgain` means the answer fits several people or departments, so `ack` asks which one and the slot stays open. */
type SlotAnswer = { draft: ConversationDraftLike; ack: string; askAgain?: boolean }

type SlotResolver = (
    answer: string,
    draft: ConversationDraftLike,
    ctx: SlotContext
) => Promise<SlotAnswer>

const SLOT_RESOLVERS: Record<ConversationSlot, SlotResolver> = {
    assignee: async (answer, draft) => {
        const { person: { match, confidence, among } } = await resolvePeopleAndDepartment({ person: answer, department: draft.departmentName })
        if (confidence === "shared") return { draft, ack: whichOneQuestion(answer, among), askAgain: true }
        return {
            draft: {
                ...draft,
                assigneeId: match?.id ?? null,
                assigneeName: match?.name ?? answer.trim(),
            },
            ack: match
                ? `Assigned to ${match.firstName}.`
                : `Couldn't match "${answer}" to an active user. I'll leave it unassigned — you can reassign it in Task Matrix.`,
        }
    },

    department: async (answer, draft, { senderStoreId }) => {
        const { department: { match, confidence, among } } = await resolvePeopleAndDepartment({ department: answer }, senderStoreId)
        if (confidence === "shared") return { draft, ack: whichOneQuestion(answer, among), askAgain: true }
        return {
            draft: {
                ...draft,
                departmentId: match?.id ?? null,
                departmentName: match?.name ?? answer.trim(),
            },
            ack: match
                ? `Department set to ${match.name}.`
                : `Couldn't match "${answer}" to a department. I'll leave that blank — you can set it in Task Matrix.`,
        }
    },

    dueDate: async (answer, draft) => {
        const resolved = resolveDueDateLocally(answer)
        return {
            draft: { ...draft, dueDate: resolved ?? draft.dueDate },
            ack: resolved
                ? `Due date set for ${resolved.toLocaleDateString(undefined, { month: "short", day: "numeric" })}.`
                : `Couldn't understand "${answer}" as a date. I'll default it to today unless you correct it.`,
        }
    },

    priority: async (answer, draft, ctx) => {
        const resolved = resolvePriorityAnswer(answer, ctx.rankFallbackPriority)
        return {
            draft: { ...draft, priority: resolved },
            ack: `Priority set to ${resolved}.`,
        }
    },
}

export async function resolveSlotAnswer(
    slot: ConversationSlot,
    answer: string,
    draft: ConversationDraftLike,
    ctx: SlotContext
): Promise<SlotAnswer> {
    return SLOT_RESOLVERS[slot](answer, draft, ctx)
}
