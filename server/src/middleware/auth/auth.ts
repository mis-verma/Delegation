import type { Request, Response, NextFunction } from "express";
import jwt from 'jsonwebtoken';
import { env } from "../../config/index.js";
import { AppError, asyncHandler } from "../../utils/index.js";
import type { Role } from "../../db/schema/core.js";
import { db } from "../../config/db.js";
import { users } from "../../db/schema/core.js";
import { eq } from "drizzle-orm";
import { cached } from "../../config/queryCache.js";
import { AUTH_USER_TTL_SECONDS, authUserKey } from "./authCache.js";
import { settingsService } from "../../modules/settings/settings.service.js";
import { reportingDepartmentIdsOf } from "../../modules/departments/departmentTeams.js";

export type AccessTokenPayload = { sub: string; role: Role; departmentId?: string; storeId?: string; reportingDepartmentIds?: string[]; iat?: number };

export const passwordChangeStamp = () => new Date(Math.floor(Date.now() / 1000) * 1000);

export const tokenPredatesPasswordChange = (iat: number | undefined, passwordChangedAt: Date | null | undefined) =>
    !!passwordChangedAt && (typeof iat !== 'number' || iat < Math.floor(passwordChangedAt.getTime() / 1000));

declare global {
    namespace Express {
        interface Request {
            user?: AccessTokenPayload;
            viewingAs?: { adminId: string };
            rawBody?: Buffer;
        }
    }
}

const isPasswordSetupCall = (req: Request) => {
    const path = `${req.baseUrl}${req.path}`.replace(/\/+$/, '');
    return (req.method === 'GET' && path.endsWith('/users/me')) || (req.method === 'POST' && path.endsWith('/users/me/password'));
};

const loadAuthUser = (id: string) => cached(authUserKey(id), AUTH_USER_TTL_SECONDS, async () => {
    const [row] = await db.select({
        role: users.role,
        isActive: users.isActive,
        departmentId: users.departmentId,
        storeId: users.storeId,
        passwordChangedAt: users.passwordChangedAt,
        mustChangePassword: users.mustChangePassword,
    }).from(users).where(eq(users.id, id)).limit(1);
    return row ? { ...row, reportingDepartmentIds: await reportingDepartmentIdsOf(row) } : null;
});

const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const OWNER_WRITE_PATHS = [/^\/auth(\/|$)/, /^\/users\/me(\/(password|avatar))?$/, /^\/notifications(\/|$)/];

export const ownerMayWrite = (req: Request) => {
    const path = `${req.baseUrl}${req.path}`.replace(/\/+$/, '');
    return OWNER_WRITE_PATHS.some((pattern) => pattern.test(path));
};

const MAINTENANCE_OPEN_PATHS = [/^\/auth(\/|$)/, /^\/settings\/status$/, /^\/users\/me$/, /^\/notifications(\/|$)/];

export const maintenanceBlocks = (role: Role, path: string, maintenanceMode: boolean) =>
    maintenanceMode && role !== "ADMIN" && role !== "PC" && role !== "OWNER" && !MAINTENANCE_OPEN_PATHS.some((pattern) => pattern.test(path.replace(/\/+$/, "")));

const effectiveRole = (role: Role): Role => (role === "OWNER" ? "PC" : role);

export const authenticate = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;

    if (!header?.startsWith('Bearer ')) return next(AppError.unauthorized('Missing access token'));

    const token = header.slice('Bearer '.length);

    let payload: AccessTokenPayload;
    try {
        payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] }) as AccessTokenPayload;
    } catch {
        return next(AppError.unauthorized('Invalid or expired access token'));
    }

    const cachedUser = await loadAuthUser(payload.sub);
    const currentUser = cachedUser && {
        ...cachedUser,
        passwordChangedAt: cachedUser.passwordChangedAt ? new Date(cachedUser.passwordChangedAt) : null,
    };

    if (!currentUser || !currentUser.isActive) {
        return next(AppError.unauthorized('Account is no longer active'));
    }
    if (tokenPredatesPasswordChange(payload.iat, currentUser.passwordChangedAt)) {
        return next(AppError.unauthorized('Password was changed. Please sign in again.'));
    }

    if (currentUser.mustChangePassword && !isPasswordSetupCall(req)) {
        return next(AppError.forbidden('Choose your own password before you continue.'));
    }

    if (currentUser.role === "OWNER" && !READ_ONLY_METHODS.has(req.method) && !ownerMayWrite(req)) {
        return next(AppError.forbidden("The owner view is read only, so nothing can be changed from this account."));
    }

    const settingsNow = settingsService.getCached();
    if (maintenanceBlocks(currentUser.role, `${req.baseUrl}${req.path}`, settingsNow.maintenanceMode)) {
        return next(new AppError(settingsNow.maintenanceMessage || "The app is down for maintenance. Please try again soon.", 503));
    }

    const viewAsId = req.headers["x-view-as"];
    if (typeof viewAsId === "string" && viewAsId && viewAsId !== payload.sub && currentUser.role === "ADMIN") {
        if (!READ_ONLY_METHODS.has(req.method)) {
            return next(AppError.forbidden("You are previewing someone else’s account, so nothing can be changed. Exit the preview first."));
        }
        const target = await loadAuthUser(viewAsId);
        if (!target || !target.isActive || target.role === "ADMIN") {
            return next(AppError.forbidden("That account can’t be previewed. Exit the preview and pick someone else."));
        }
        req.user = {
            sub: viewAsId,
            role: effectiveRole(target.role),
            departmentId: target.departmentId ?? undefined,
            storeId: target.storeId ?? undefined,
            reportingDepartmentIds: target.reportingDepartmentIds,
        };
        req.viewingAs = { adminId: payload.sub };
        return next();
    }

    req.user = {
        sub: payload.sub,
        role: effectiveRole(currentUser.role),
        departmentId: currentUser.departmentId ?? undefined,
        storeId: currentUser.storeId ?? undefined,
        reportingDepartmentIds: currentUser.reportingDepartmentIds,
    };
    next();
});

export const requireRole = (...roles: Role[]) => {
    return (req: Request, _res: Response, next: NextFunction) => {
        if (!req.user) return next(AppError.unauthorized());
        
        if (!roles.includes(req.user.role)) return next(AppError.forbidden());
        
        next();
    };
};
