import type { Request , Response } from "express"
import { notificationService } from "./notification.service.js"
import { z } from "zod"
import { pushService } from "./push.service.js"
import { asyncHandler } from "../../utils/asyncHandler.js"
import { routeParam } from "../../utils/routeParam.js"
import { NATIVE_PUSH_PLATFORMS } from "../../db/schema/core.js"

const HHMM = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)
const PUSH_HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"]
const isPushServiceUrl = (value: string) => {
    try {
        const url = new URL(value)
        return url.protocol === "https:" && PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
    } catch {
        return false
    }
}
const subscribeSchema = z.object({ endpoint: z.string().url().max(2048).refine(isPushServiceUrl, "That is not a supported push service address."), keys: z.object({ p256dh: z.string().min(1).max(255), auth: z.string().min(1).max(255) }) })
const renewSchema = z.object({ oldEndpoint: z.string().url().max(2048), subscription: subscribeSchema })
const unsubscribeSchema = z.object({ endpoint: z.string().url().max(2048) })
const appTokenSchema = z.object({ platform: z.enum(NATIVE_PUSH_PLATFORMS), token: z.string().trim().min(1).max(4096) })
const appRemoveSchema = z.object({ token: z.string().trim().min(1).max(4096) })
const unreadSchema = z.object({ ids: z.array(z.string().min(1).max(191)).min(1).max(500) })
const listSchema = z.object({
    before: z.string().max(400).optional(),
    unread: z.enum(["1"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})

const parseCursor = (cursor?: string) => {
    if (!cursor) return undefined
    const [iso, id] = cursor.split("|")
    const at = new Date(iso ?? "")
    return Number.isNaN(at.getTime()) || !id ? undefined : { at, id }
}

const prefsSchema = z.object({ quietStart: HHMM.nullable(), quietEnd: HHMM.nullable(), morningDigest: z.boolean() })

export const notificationController = {
    markUnread : asyncHandler(async (req : Request , res : Response) => {
        const { ids } = unreadSchema.parse(req.body)
        await notificationService.markUnread(req.user!.sub, ids)
        res.json({ success : true })
    }),

    pushStatus : asyncHandler(async (req : Request , res : Response) => {
        const [configured, publicKey, devices] = await Promise.all([pushService.isConfigured(), pushService.publicKey(), pushService.deviceCount(req.user!.sub)])
        const appPlatforms = NATIVE_PUSH_PLATFORMS.filter((platform) => pushService.isAppPushConfigured(platform))
        res.json({ success : true, data : { configured, publicKey, devices, appPlatforms } })
    }),

    pushRegisterApp : asyncHandler(async (req : Request , res : Response) => {
        const { platform, token } = appTokenSchema.parse(req.body)
        if (!pushService.isAppPushConfigured(platform)) { res.status(503).json({ success : false, message : "Phone alerts for the app are not set up on this server yet." }); return }
        await pushService.registerApp(req.user!.sub, platform, token)
        res.json({ success : true })
    }),

    pushRemoveApp : asyncHandler(async (req : Request , res : Response) => {
        await pushService.removeApp(req.user!.sub, appRemoveSchema.parse(req.body).token)
        res.json({ success : true })
    }),

    pushSubscribe : asyncHandler(async (req : Request , res : Response) => {
        if (!(await pushService.isConfigured())) { res.status(503).json({ success : false, message : "Push notifications are not set up on this server yet." }); return }
        await pushService.subscribe(req.user!.sub, subscribeSchema.parse(req.body), req.get("user-agent") ?? undefined)
        res.json({ success : true })
    }),

    pushRenew : asyncHandler(async (req : Request , res : Response) => {
        if (!(await pushService.isConfigured())) { res.status(503).json({ success : false, message : "Push notifications are not set up on this server yet." }); return }
        const { oldEndpoint, subscription } = renewSchema.parse(req.body)
        const renewed = await pushService.renew(oldEndpoint, subscription)
        res.status(renewed ? 200 : 404).json({ success : renewed })
    }),

    pushUnsubscribe : asyncHandler(async (req : Request , res : Response) => {
        await pushService.unsubscribe(req.user!.sub, unsubscribeSchema.parse(req.body).endpoint)
        res.json({ success : true })
    }),

    getPreferences : asyncHandler(async (req : Request , res : Response) => {
        res.json({ success : true, data : await pushService.getPreferences(req.user!.sub) })
    }),

    savePreferences : asyncHandler(async (req : Request , res : Response) => {
        res.json({ success : true, data : await pushService.savePreferences(req.user!.sub, prefsSchema.parse(req.body)) })
    }),

    list : asyncHandler( async (req : Request , res : Response) => {
        const query = listSchema.parse(req.query)
        const notifications = await notificationService.listForUser(req.user!.sub, req.user!.role, {
            before: parseCursor(query.before),
            unreadOnly: query.unread === "1",
            limit: query.limit,
            hideTodos: !!req.viewingAs,
        })
        res.json({ success : true , data : notifications })
    }),

    unreadCount : asyncHandler(async (req : Request , res : Response) => {
        res.json({ success : true, data : { unread : await notificationService.unreadCountForUser(req.user!.sub, req.user!.role, !!req.viewingAs) } })
    }),

    markRead : asyncHandler(async (req : Request , res : Response) => {
        const notification = await notificationService.markRead(routeParam(req, "id") , req.user!.sub);
        res.json({ success : true, data : notification})
    }),

    markAllRead : asyncHandler(async (req : Request , res : Response) => {
        await notificationService.markAllRead(req.user!.sub);
        res.json({ success : true})
    })
}