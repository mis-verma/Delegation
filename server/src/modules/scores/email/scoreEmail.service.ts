import { and, asc, eq, inArray, ne, or } from "drizzle-orm"
import { db } from "../../../config/db.js"
import { env } from "../../../config/env.js"
import { sendMail } from "../../../config/mailer.js"
import { users } from "../../../db/schema/core.js"
import type { AccessTokenPayload } from "../../../middleware/auth/auth.js"
import { AppError } from "../../../utils/AppError.js"
import { mapLimit } from "../../../utils/mapLimit.js"
import { isAdminOrPc, isDepartmentHeadRole } from "../../../utils/roles.js"
import { auditService } from "../../audit/audit.service.js"
import { inTeamOf } from "../../departments/departmentTeams.js"
import { settingsService } from "../../settings/settings.service.js"
import type { ExplorerModule } from "../scoreExplorer.js"
import { scoreExplorerService } from "../scoreExplorer.service.js"
import { withScoreSlot } from "../scoreSlots.js"
import { assertSubjectMatches, listsFor, modulesOf, reportRows, type ReportFigures, type ReportSubject } from "./scoreEmail.subject.js"
import { scoreEmailHtml, scoreEmailSubject } from "./scoreEmail.template.js"
import { scoreWorkbook, workbookName } from "./scoreEmail.workbook.js"

const PARALLEL_SENDS = 3
export const NO_EMAIL = "Email is not set up on the server yet. Ask an admin to add the mail settings."

export type ScoreEmailRequest = {
    subject: ReportSubject
    id?: string
    from: string
    to: string
    module?: ExplorerModule
    recurrence?: string
    recipientIds: string[]
    note?: string
}

const fullName = (u: { firstName: string; lastName: string | null }) => `${u.firstName} ${u.lastName ?? ""}`.trim()

const assertMayEmail = (viewer: AccessTokenPayload) => {
    if (!isAdminOrPc(viewer.role) && !isDepartmentHeadRole(viewer.role)) throw AppError.forbidden()
}

/** Reports only go to people in the app: anyone for an admin, and the head's own team plus the admins for a head. */
const reachableBy = (viewer: AccessTokenPayload) => {
    if (isAdminOrPc(viewer.role)) return undefined
    return or(
        eq(users.id, viewer.sub),
        inArray(users.role, ["ADMIN", "PC", "OWNER"]),
        ...(viewer.departmentId ? [inTeamOf(users.departmentId, viewer.departmentId)] : []),
    )
}

const recipientsQuery = (viewer: AccessTokenPayload, ids?: string[]) =>
    db.select({
        id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email, role: users.role,
        departmentId: users.departmentId, storeId: users.storeId, avatarUrl: users.avatarUrl,
    })
        .from(users)
        .where(and(eq(users.isActive, true), ne(users.email, ""), reachableBy(viewer), ids ? inArray(users.id, ids) : undefined))
        .orderBy(asc(users.firstName), asc(users.lastName), asc(users.id))

const loadFigures = async (viewer: AccessTokenPayload, q: ScoreEmailRequest): Promise<ReportFigures> => {
    const views = listsFor(q.subject, q.module)
    const [first, ...rest] = views.length ? views : (["module"] as const)
    const load = (view: typeof first) => withScoreSlot(() => scoreExplorerService.explorer(viewer, {
        from: q.from, to: q.to, view, module: q.module, recurrence: q.recurrence, parentId: q.subject === "org" ? undefined : q.id,
    }))
    const main = await load(first)
    assertSubjectMatches(q.subject, main.parent?.kind)
    const answers = [main, ...await Promise.all(rest.map(load))]
    return {
        title: main.parent?.name ?? "Whole organisation",
        from: main.window.from,
        to: main.window.to,
        modules: modulesOf(q.module),
        total: main.total,
        lists: answers.flatMap(({ view, rows, unassigned }) => (view === "module" ? [] : [{ list: view, rows: [...reportRows(rows), ...(view === "person" && unassigned ? [unassigned] : [])] }])),
    }
}

const appLink = (role: string, q: ScoreEmailRequest, figures: ReportFigures) => {
    if (!isAdminOrPc(role) && role !== "OWNER" && !isDepartmentHeadRole(role)) return env.CLIENT_URL
    const params = new URLSearchParams({ from: figures.from, to: figures.to })
    if (q.module) params.set("module", q.module)
    if (q.subject !== "org" && q.id) params.set("trail", JSON.stringify([{ id: q.id, kind: q.subject, name: figures.title }]))
    return `${env.CLIENT_URL}/admin/scores?${params.toString()}`
}

export const scoreEmailService = {
    async recipients(viewer: AccessTokenPayload) {
        assertMayEmail(viewer)
        return { emailConfigured: !!env.SMTP_HOST, people: await recipientsQuery(viewer) }
    },

    async send(viewer: AccessTokenPayload, q: ScoreEmailRequest): Promise<{ sent: number; failed: string[] }> {
        assertMayEmail(viewer)
        if (!env.SMTP_HOST) throw AppError.badRequest(NO_EMAIL)
        if (q.subject === "org" && !isAdminOrPc(viewer.role)) throw AppError.forbidden()

        const ids = [...new Set(q.recipientIds)]
        const [people, [sender]] = await Promise.all([
            recipientsQuery(viewer, ids),
            db.select({ firstName: users.firstName, lastName: users.lastName, email: users.email }).from(users).where(eq(users.id, viewer.sub)).limit(1),
        ])
        if (people.length !== ids.length) throw AppError.badRequest("Someone you picked can no longer be emailed. Check the list and try again.")

        const figures = await loadFigures(viewer, q)
        const orgName = settingsService.getCached().orgName
        const mail = {
            subject: scoreEmailSubject({ figures, orgName }),
            attachments: [{ filename: workbookName(figures), content: await scoreWorkbook(figures) }],
            ...(sender ? { replyTo: sender.email } : {}),
        }
        const senderName = sender ? fullName(sender) : orgName

        // One email each, so nobody sees who else was sent it, and one bad address does not stop the rest.
        const outcomes = await mapLimit(people, PARALLEL_SENDS, async (person) => {
            try {
                await sendMail({ ...mail, to: person.email, html: scoreEmailHtml({ figures, orgName, senderName, recipientName: person.firstName, note: q.note, link: appLink(person.role, q, figures) }) })
                return null
            } catch (err) {
                console.error(`[scores] Could not email the report to user ${person.id}`, err)
                return fullName(person)
            }
        })
        const failed = outcomes.filter((name) => name !== null)
        if (failed.length === people.length) throw new AppError("The mail server did not accept the report, so nothing was sent. Try again in a minute.", 502)

        await auditService.record({
            entityType: "ScoreReport", entityId: q.id ?? "org", action: "EMAIL", actorId: viewer.sub,
            after: { report: figures.title, from: figures.from, to: figures.to, sent: people.length - failed.length },
        })
        return { sent: people.length - failed.length, failed }
    },
}
