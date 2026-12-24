import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AccessTokenPayload } from "../../../middleware/auth/auth.js"
import { emptyBlocks } from "../scoreBlocks.js"
import { toExplorerRow } from "../scoreExplorer.js"

const mocks = vi.hoisted(() => ({
    env: { SMTP_HOST: "mail.test" as string | undefined, CLIENT_URL: "https://app.test" },
    rows: [] as unknown[][],
    sendMail: vi.fn(),
    explorer: vi.fn(),
    record: vi.fn(),
}))

/** Every query in the service ends in `orderBy` or `limit`; each takes the next prepared answer. */
vi.mock("../../../config/db.js", () => {
    const next = () => Promise.resolve(mocks.rows.shift() ?? [])
    const query = { from: () => query, where: () => query, orderBy: next, limit: next }
    return { db: { select: () => query } }
})
vi.mock("../../../config/env.js", () => ({ env: mocks.env }))
vi.mock("../../../config/mailer.js", () => ({ sendMail: mocks.sendMail }))
vi.mock("../../audit/audit.service.js", () => ({ auditService: { record: mocks.record } }))
vi.mock("../../settings/settings.service.js", () => ({ settingsService: { getCached: () => ({ orgName: "Karya" }) } }))
vi.mock("../scoreExplorer.service.js", () => ({ scoreExplorerService: { explorer: mocks.explorer } }))
vi.mock("../scoreSlots.js", () => ({ withScoreSlot: (run: () => unknown) => run() }))

const { scoreEmailService } = await import("./scoreEmail.service.js")

const viewer = (role: AccessTokenPayload["role"]) => ({ sub: "me", role, departmentId: "d1" }) as AccessTokenPayload
const person = (id: string) => ({ id, firstName: id, lastName: null, email: `${id}@example.com`, role: "MANAGER" })
const request = { subject: "department" as const, id: "d1", from: "2026-12-01", to: "2026-12-24", recipientIds: ["asha", "ravi"] }

beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    mocks.env.SMTP_HOST = "mail.test"
    mocks.rows = [[person("asha"), person("ravi")], [{ firstName: "Meena", lastName: "Thakur", email: "meena@example.com" }]]
    mocks.sendMail.mockResolvedValue(undefined)
    mocks.explorer.mockImplementation((_viewer, q: { view: string }) => Promise.resolve({
        view: q.view, window: { from: request.from, to: request.to }, parent: { kind: "department", name: "Sales" },
        total: toExplorerRow({ id: "total", name: "Total", kind: "total" }, emptyBlocks()), rows: [], unassigned: null,
    }))
})

describe("sending a score report", () => {
    it("sends each person their own email with the file, and replies go to the sender", async () => {
        await expect(scoreEmailService.send(viewer("ADMIN"), request)).resolves.toEqual({ sent: 2, failed: [] })
        expect(mocks.sendMail.mock.calls.map(([mail]) => mail.to)).toEqual(["asha@example.com", "ravi@example.com"])
        const mail = mocks.sendMail.mock.calls[0]?.[0]
        expect(mail).toMatchObject({ replyTo: "meena@example.com", attachments: [{ filename: "sales-report-2026-12-01-to-2026-12-24.xlsx" }] })
        expect(mocks.record).toHaveBeenCalledWith(expect.objectContaining({ action: "EMAIL", actorId: "me" }))
    })
    it("carries on past an address that fails, and says whose it was", async () => {
        mocks.sendMail.mockRejectedValueOnce(new Error("no such mailbox"))
        await expect(scoreEmailService.send(viewer("PC"), request)).resolves.toEqual({ sent: 1, failed: ["asha"] })
    })
    it("reports an error when nothing could be sent", async () => {
        mocks.sendMail.mockRejectedValue(new Error("server down"))
        await expect(scoreEmailService.send(viewer("ADMIN"), request)).rejects.toMatchObject({ statusCode: 502 })
        expect(mocks.record).not.toHaveBeenCalled()
    })
    it("refuses staff, and a head asking for the whole organisation", async () => {
        await expect(scoreEmailService.send(viewer("USER"), request)).rejects.toMatchObject({ statusCode: 403 })
        await expect(scoreEmailService.send(viewer("MANAGER"), { ...request, subject: "org", id: undefined })).rejects.toMatchObject({ statusCode: 403 })
        expect(mocks.sendMail).not.toHaveBeenCalled()
    })
    it("sends nothing when someone picked is out of reach", async () => {
        mocks.rows[0] = [person("asha")]
        await expect(scoreEmailService.send(viewer("MANAGER"), request)).rejects.toMatchObject({ statusCode: 400 })
        expect(mocks.sendMail).not.toHaveBeenCalled()
    })
    it("says so when email is not set up", async () => {
        mocks.env.SMTP_HOST = undefined
        await expect(scoreEmailService.send(viewer("ADMIN"), request)).rejects.toMatchObject({ statusCode: 400 })
        expect(mocks.explorer).not.toHaveBeenCalled()
    })
})
