import { managedStoreIdsOf } from "../stores/storeManagers.js"
import path from "node:path";
import fs from "node:fs";
import { db } from "../../config/db.js";
import { users, departments, occupations, stores, dressTypes, customRoles, refreshTokens, passwordResetTokens, notifications } from "../../db/schema/core.js";
import { eq, and, or, desc, asc, sql, inArray, ne } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { AppError } from "../../utils/AppError.js";
import { auditService } from "../audit/audit.service.js";
import { hashPassword, comparePassword, deriveDefaultRank } from "../../utils/password.js";
import { passwordChangeStamp, type AccessTokenPayload } from "../../middleware/auth/auth.js";
import { presenceService } from "../presence/presence.service.js";
import { disconnectUserSockets } from "../../sockets/socket.js";
import { invalidateAuthUsers } from "../../middleware/auth/authCache.js";
import type { CreateUserInput, UpdateUserInput, UpdateOwnProfileInput, BulkUpdateUsersInput } from "./user.validation.js";
import { assertPhoneAvailable } from "./phone.js";
import { mapDuplicateUserError } from "./dbErrors.js";
import {
    assertCanDeactivate,
    assertAnotherActiveAdmin,
    lockAdmins,
    revokeSessions,
    spendResetLinks,
    LAST_ADMIN_MESSAGE,
} from "./userGuards.js";
import { userOffboardingService } from "./userOffboarding.service.js";
import { notificationService, notifySafely } from "../notifications/notification.service.js";
import { refreshAuditsByOccupation, refreshLiveChecklistsForUsers } from "./userChecklistSync.js";
import { isAdminOrPc, isDepartmentHeadRole, isOwnScopeRole } from "../../utils/roles.js"
import { inTeamOf } from "../departments/departmentTeams.js"
import { assignEmployeeId } from "./employeeId.js";
import { assertOccupation, carryOccupations, occupationNamed } from "../departments/occupations.js";
import { emitOrgChanged } from "../../sockets/socket.js";
import { invalidate } from "../../config/queryCache.js";

export { assertCanDeactivate, revokeSessions };

const isReferencedError = (err: unknown) => {
    const e = err as { code?: string; cause?: { code?: string } } | null;
    return e?.code === 'ER_ROW_IS_REFERENCED_2' || e?.cause?.code === 'ER_ROW_IS_REFERENCED_2';
};

function assertFound<T>(entity: T | undefined, message: string = 'User not found'): asserts entity is T {
    if (!entity) throw AppError.notFound(message);
}

const publicUserColumns = {
    id: users.id,
    email: users.email,
    firstName: users.firstName,
    lastName: users.lastName,
    role: users.role,
    customRoleId: users.customRoleId,
    gender: users.gender,
    dressTypeId: users.dressTypeId,
    reportsToId: users.reportsToId,
    departmentId: users.departmentId,
    occupationId: users.occupationId,
    storeId: users.storeId,
    isActive: users.isActive,
    rank: users.rank,
    phone: users.phone,
    avatarUrl: users.avatarUrl,
    weekOffDays: users.weekOffDays,
    deactivatedAt: users.deactivatedAt,
    employeeId: users.employeeId,
    mustChangePassword: users.mustChangePassword,
    canCompleteAll: users.canCompleteAll,
    checklistQuestionView: users.checklistQuestionView,
    createdAt: users.createdAt,
    updatedAt: users.updatedAt,
};

const getSafeById = async (id: string) => {
    const [user] = await db.select(publicUserColumns).from(users).where(eq(users.id, id)).limit(1);
    return user;
};

const userSnapshot = (u: {
    email: string; role: string; customRoleId?: string | null; isActive: boolean; firstName: string; lastName: string | null; gender: string | null; dressTypeId: string | null; reportsToId?: string | null;
    phone: string | null; departmentId: string | null; occupationId?: string | null; storeId: string | null; weekOffDays: number[] | null; rank?: number | null; employeeId?: string | null; canCompleteAll?: boolean; checklistQuestionView?: boolean;
}) => ({
    email: u.email,
    role: u.role,
    customRoleId: u.customRoleId ?? null,
    isActive: u.isActive,
    firstName: u.firstName,
    lastName: u.lastName,
    gender: u.gender,
    dressTypeId: u.dressTypeId,
    reportsToId: u.reportsToId ?? null,
    phone: u.phone,
    departmentId: u.departmentId,
    occupationId: u.occupationId ?? null,
    storeId: u.storeId,
    weekOffDays: u.weekOffDays,
    rank: u.rank ?? null,
    employeeId: u.employeeId ?? null,
    canCompleteAll: u.canCompleteAll ?? false,
    checklistQuestionView: u.checklistQuestionView ?? false,
});

const getActiveCustomRoleOrThrow = async (id: string) => {
    const [row] = await db.select().from(customRoles).where(eq(customRoles.id, id)).limit(1);
    if (!row || !row.isActive) throw AppError.badRequest("That role doesn't exist or is turned off.");
    return row;
};

const sameDays = (a: number[] | null | undefined, b: number[] | null | undefined) =>
    JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());

const assertOrgRefs = async (departmentId?: string | null, storeId?: string | null, dressTypeId?: string | null) => {
    if (departmentId) {
        const [d] = await db.select({ id: departments.id }).from(departments).where(eq(departments.id, departmentId)).limit(1);
        if (!d) throw AppError.badRequest("That department doesn't exist.");
    }
    if (storeId) {
        const [s] = await db.select({ id: stores.id }).from(stores).where(eq(stores.id, storeId)).limit(1);
        if (!s) throw AppError.badRequest("That store doesn't exist.");
    }
    if (dressTypeId) {
        const [t] = await db.select({ id: dressTypes.id }).from(dressTypes).where(eq(dressTypes.id, dressTypeId)).limit(1);
        if (!t) throw AppError.badRequest("That dress type doesn't exist.");
    }
};

const MAX_CHAIN_DEPTH = 25;
const assertReportsTo = async (userId: string | null, reportsToId: string | null | undefined) => {
    if (!reportsToId) return;
    if (userId && reportsToId === userId) throw AppError.badRequest("A person can't report to themself.");
    let cursor: string | null = reportsToId;
    for (let depth = 0; cursor && depth < MAX_CHAIN_DEPTH; depth += 1) {
        const [row] = await db.select({ id: users.id, isActive: users.isActive, reportsToId: users.reportsToId }).from(users).where(eq(users.id, cursor)).limit(1);
        if (!row) throw AppError.badRequest("That person doesn't exist.");
        if (depth === 0 && !row.isActive) throw AppError.badRequest("That person is deactivated, so they can't be someone's head.");
        if (userId && row.reportsToId === userId) throw AppError.badRequest("That would make a loop: that person already reports to this one, directly or through others.");
        cursor = row.reportsToId;
    }
};

const unlinkAvatarFile = (avatarUrl: string | null | undefined) => {
    if (!avatarUrl) return;
    const filePath = path.resolve(process.cwd(), "uploads", "avatars", path.basename(avatarUrl));
    fs.unlink(filePath, (err) => {
        if (err && err.code !== "ENOENT") console.error("Failed to delete avatar file from disk:", err);
    });
};

const applyPasswordChange = async (
    id: string,
    passwordHash: string,
    audit: { actorId: string; email: string },
    mustChangePassword = false,
) => {
    await db.transaction(async (tx) => {
        await tx.update(users).set({ passwordHash, passwordChangedAt: passwordChangeStamp(), mustChangePassword, updatedAt: new Date() }).where(eq(users.id, id));
        await revokeSessions(id, tx);
        await spendResetLinks(id, tx);
        await auditService.recordInTx(tx, {
            entityType: "User",
            entityId: id,
            action: "PASSWORD_RESET",
            actorId: audit.actorId,
            before: { email: audit.email },
        });
    });
    await invalidateAuthUsers(id);
    disconnectUserSockets(id);
};

export const userService = {
    async list(page?: number, limit?: number) {
        if (page && limit) {
            const [rows, totalRows] = await Promise.all([
                db.select(publicUserColumns).from(users).orderBy(desc(users.createdAt), asc(users.id)).offset((page - 1) * limit).limit(limit),
                db.select({ count: sql<number>`count(*)` }).from(users),
            ]);
            const total = Number(totalRows[0]?.count ?? 0);
            return {
                data: rows,
                meta: { page, limit, total, totalPages: Math.ceil(total / limit), hasNext: page * limit < total },
            };
        }

        const data = await db.select(publicUserColumns).from(users).orderBy(desc(users.createdAt), asc(users.id));
        return { data };
    },

    async getById(id: string) {
        const user = await getSafeById(id);
        assertFound(user);
        return user;
    },

    async create(input: CreateUserInput, actorId: string) {
        const { password, ...profile } = input;
        return userService.createWithHash(profile, await hashPassword(password), actorId, true);
    },

    async createWithHash(input: Omit<CreateUserInput, 'password'>, passwordHash: string, actorId: string, mustChangePassword: boolean) {
        const email = input.email.trim().toLowerCase();
        const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
        if (existing) throw AppError.conflict('Email already registered');
        await assertPhoneAvailable(input.phone);
        await assertOrgRefs(input.departmentId, input.storeId, input.dressTypeId);
        await assertOccupation(input.occupationId, input.departmentId ?? null);
        await assertReportsTo(null, input.reportsToId);

        let role = input.role;
        let customRoleId: string | null = null;
        if (input.customRoleId) {
            const customRole = await getActiveCustomRoleOrThrow(input.customRoleId);
            role = customRole.baseRole;
            customRoleId = customRole.id;
        }

        const rank = deriveDefaultRank(role);
        const id = createId();

        try {
            await db.insert(users).values({
                id,
                email,
                passwordHash,
                mustChangePassword,
                firstName: input.firstName,
                lastName: input.lastName ?? null,
                role,
                customRoleId,
                departmentId: input.departmentId ?? null,
                storeId: input.storeId ?? null,
                gender: input.gender ?? null,
                dressTypeId: input.dressTypeId ?? null,
                occupationId: input.occupationId ?? null,
                reportsToId: input.reportsToId ?? null,
                phone: input.phone ?? null,
                weekOffDays: input.weekOffDays?.length ? input.weekOffDays : null,
                rank,
                employeeId: input.employeeId ?? null,
            });
        } catch (err) {
            throw mapDuplicateUserError(err);
        }
        await assignEmployeeId(id);

        const user = await getSafeById(id);
        assertFound(user);

        await auditService.record({
            entityType: "User",
            entityId: user.id,
            action: "CREATE",
            actorId,
            after: userSnapshot(user),
        });
        if (user.occupationId) await refreshAuditsByOccupation(`adding ${id}`);
        emitOrgChanged("user", user.id);

        return user;
    },

    async update(id: string, input: UpdateUserInput, actorId: string, actorRole?: string) {
        const before = await getSafeById(id);
        assertFound(before);

        const nextEmployeeId = input.employeeId !== undefined ? input.employeeId.trim().toUpperCase() : undefined;
        const employeeIdChanged = nextEmployeeId !== undefined && nextEmployeeId !== before.employeeId;
        if (employeeIdChanged) {
            if (actorRole !== 'ADMIN') throw AppError.forbidden("Only an admin can change an employee ID.");
            const [owner] = await db.select({ firstName: users.firstName, lastName: users.lastName }).from(users)
                .where(and(eq(users.employeeId, nextEmployeeId), ne(users.id, id))).limit(1);
            if (owner) throw AppError.conflict(`Employee ID ${nextEmployeeId} already belongs to ${[owner.firstName, owner.lastName].filter(Boolean).join(' ')}.`);
        }

        const completeAllChanged = input.canCompleteAll !== undefined && input.canCompleteAll !== before.canCompleteAll;
        if (completeAllChanged && actorRole !== 'ADMIN') throw AppError.forbidden("Only an admin can give or remove Complete all.");
        const questionViewChanged = input.checklistQuestionView !== undefined && input.checklistQuestionView !== before.checklistQuestionView;
        if (questionViewChanged && !isAdminOrPc(actorRole)) throw AppError.forbidden("Only an admin or PC can change the checklist questions view.");

        let newRole = input.role ?? before.role;
        let newCustomRoleId: string | null | undefined = input.customRoleId;
        if (input.customRoleId) {
            const customRole = await getActiveCustomRoleOrThrow(input.customRoleId);
            newRole = customRole.baseRole;
            newCustomRoleId = customRole.id;
        } else if (input.customRoleId === undefined && input.role !== undefined && before.customRoleId) {
            newCustomRoleId = null;
        }
        const roleChanged = newRole !== before.role;
        if (roleChanged && id === actorId) throw AppError.badRequest("You can't change your own role.");

        const deactivating = input.isActive === false && before.isActive;
        const reactivating = input.isActive === true && !before.isActive;
        if (deactivating) {
            if (id === actorId) throw AppError.badRequest("You can't deactivate your own account.");
            const summary = await userOffboardingService.summary(id);
            if (summary.hasOpenWork) throw AppError.badRequest("Use Deactivate with hand-over: this person still has open work.");
        }

        const normalizedEmail = input.email !== undefined ? input.email.trim().toLowerCase() : undefined;
        if (normalizedEmail !== undefined && normalizedEmail !== before.email) {
            const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
            if (existing) throw AppError.conflict('Email already registered');
        }
        if (input.phone) await assertPhoneAvailable(input.phone, id);
        await assertOrgRefs(input.departmentId, input.storeId, input.dressTypeId);
        if (input.reportsToId !== undefined) await assertReportsTo(id, input.reportsToId);
        const nextDepartmentId = input.departmentId === undefined ? before.departmentId : input.departmentId;
        await assertOccupation(input.occupationId, nextDepartmentId);

        const set: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
        if (normalizedEmail !== undefined) set.email = normalizedEmail;
        if (input.firstName !== undefined) set.firstName = input.firstName;
        if (input.lastName !== undefined) set.lastName = input.lastName;
        if (input.gender !== undefined) set.gender = input.gender;
        if (input.dressTypeId !== undefined) set.dressTypeId = input.dressTypeId;
        if (input.reportsToId !== undefined) set.reportsToId = input.reportsToId;
        if (input.departmentId !== undefined) set.departmentId = input.departmentId;
        if (input.occupationId !== undefined) set.occupationId = input.occupationId;
        else if (nextDepartmentId !== before.departmentId && before.occupationId) set.occupationId = (await carryOccupations([before.occupationId], nextDepartmentId))(before.occupationId);
        if (input.storeId !== undefined) set.storeId = input.storeId;
        if (input.weekOffDays !== undefined) set.weekOffDays = input.weekOffDays;
        if (input.phone !== undefined) set.phone = input.phone;
        if (input.isActive !== undefined) set.isActive = input.isActive;
        if (employeeIdChanged) set.employeeId = nextEmployeeId;
        if (completeAllChanged) set.canCompleteAll = input.canCompleteAll;
        if (questionViewChanged) set.checklistQuestionView = input.checklistQuestionView;
        if (roleChanged) {
            set.role = newRole;
            set.rank = deriveDefaultRank(newRole, input.rank);
        } else if (input.rank !== undefined) {
            set.rank = input.rank;
        }
        if (newCustomRoleId !== undefined && newCustomRoleId !== (before.customRoleId ?? null)) set.customRoleId = newCustomRoleId;
        if (deactivating) set.deactivatedAt = new Date();
        if (reactivating) set.deactivatedAt = null;

        const sensitive = roleChanged || deactivating || reactivating || completeAllChanged;
        const leavesAdmin = before.role === 'ADMIN' && before.isActive && roleChanged;

        let user: Awaited<ReturnType<typeof getSafeById>>;
        try {
            user = await db.transaction(async (tx) => {
                if (leavesAdmin) await assertAnotherActiveAdmin(tx, [id]);
                if (deactivating) await assertCanDeactivate(id, before.role, actorId, tx);

                await tx.update(users).set(set).where(eq(users.id, id));
                if (deactivating) await revokeSessions(id, tx);

                const [updated] = await tx.select(publicUserColumns).from(users).where(eq(users.id, id)).limit(1);
                assertFound(updated);
                if (sensitive) {
                    await auditService.recordInTx(tx, {
                        entityType: "User", entityId: id, action: "UPDATE", actorId,
                        before: userSnapshot(before), after: userSnapshot(updated),
                    });
                }
                return updated;
            });
        } catch (err) {
            throw mapDuplicateUserError(err);
        }
        assertFound(user);
        await invalidateAuthUsers(id);

        if (!sensitive) {
            await auditService.record({
                entityType: "User", entityId: id, action: "UPDATE", actorId,
                before: userSnapshot(before), after: userSnapshot(user),
            });
        }

        if (roleChanged || user.departmentId !== before.departmentId || user.storeId !== before.storeId || user.isActive !== before.isActive) {
            disconnectUserSockets(id);
        }

        if (before.departmentId && user.departmentId !== before.departmentId) {
            const oldDepartmentId = before.departmentId;
            await notifySafely(() => notificationService.notifyAssigneeMovedTeam(id, oldDepartmentId, user.departmentId ?? null));
        }

        if (!sameDays(user.weekOffDays, before.weekOffDays) || user.departmentId !== before.departmentId || user.storeId !== before.storeId || user.isActive !== before.isActive) {
            await refreshLiveChecklistsForUsers([id], `updating ${id}`);
        }
        const checkedElsewhere = user.occupationId !== before.occupationId || user.storeId !== before.storeId || user.isActive !== before.isActive;
        if (checkedElsewhere && (user.occupationId || before.occupationId)) await refreshAuditsByOccupation(`updating ${id}`);
        emitOrgChanged("user", id);

        return user;
    },

    async bulkUpdate(input: BulkUpdateUsersInput, actorId: string) {
        const { ids, departmentId, storeId, role, occupation } = input;
        await assertOrgRefs(departmentId, storeId);

        const { changed, orgChanged, leftTeam } = await db.transaction(async (tx) => {
            const rows = await tx.select(publicUserColumns).from(users).where(inArray(users.id, ids)).for("update");
            if (rows.length !== ids.length) throw AppError.notFound("Some of the selected people no longer exist. Refresh the list and try again.");

            if (role !== undefined) {
                const me = rows.find((r) => r.id === actorId);
                if (me && me.role !== role) throw AppError.badRequest("You can't change your own role.");
                if (role !== "ADMIN" && rows.some((r) => r.role === "ADMIN" && r.isActive)) {
                    const admins = await lockAdmins(tx);
                    if (!admins.some((a) => a.isActive && !ids.includes(a.id))) throw AppError.badRequest(LAST_ADMIN_MESSAGE);
                }
            }

            const departmentAfter = (before: { departmentId: string | null }) => (departmentId === undefined ? before.departmentId : departmentId);
            if (occupation && rows.some((r) => !departmentAfter(r))) throw AppError.badRequest("An occupation belongs to a department. Give everyone you picked a department first.");
            const occupationIds = occupation ? await occupationNamed(tx, occupation, rows.map((r) => departmentAfter(r)!), actorId) : null;
            const occupationAfter = departmentId === undefined ? null : await carryOccupations(rows.map((r) => r.occupationId), departmentId);
            const changed: string[] = [];
            const orgChanged: string[] = [];
            const leftTeam: { id: string; oldDepartmentId: string }[] = [];
            for (const before of rows) {
                const set: Partial<typeof users.$inferInsert> = {};
                if (departmentId !== undefined && departmentId !== before.departmentId) {
                    set.departmentId = departmentId;
                    if (occupationAfter) set.occupationId = occupationAfter(before.occupationId);
                }
                if (occupation !== undefined) {
                    const next = occupationIds?.get(departmentAfter(before)!) ?? null;
                    if (next !== before.occupationId || set.occupationId !== undefined) set.occupationId = next;
                }
                if (storeId !== undefined && storeId !== before.storeId) set.storeId = storeId;
                if (role !== undefined && role !== before.role) {
                    set.role = role;
                    set.rank = deriveDefaultRank(role);
                }
                if (!Object.keys(set).length) continue;
                set.updatedAt = new Date();

                await tx.update(users).set(set).where(eq(users.id, before.id));
                const after = { ...before, ...set } as typeof before;
                await auditService.recordInTx(tx, {
                    entityType: "User", entityId: before.id, action: "UPDATE", actorId,
                    before: userSnapshot(before), after: userSnapshot(after),
                });
                changed.push(before.id);
                if (set.departmentId !== undefined || set.storeId !== undefined) orgChanged.push(before.id);
                if (set.departmentId !== undefined && before.departmentId) leftTeam.push({ id: before.id, oldDepartmentId: before.departmentId });
            }
            return { changed, orgChanged, leftTeam };
        });

        await invalidateAuthUsers(...changed);
        for (const id of changed) disconnectUserSockets(id);
        await refreshLiveChecklistsForUsers(orgChanged, "a bulk move");
        if (orgChanged.length || (occupation !== undefined && changed.length)) await refreshAuditsByOccupation("a bulk change");
        for (const move of leftTeam) {
            await notifySafely(() => notificationService.notifyAssigneeMovedTeam(move.id, move.oldDepartmentId, departmentId ?? null));
        }
        if (occupation) {
            await invalidate("lookup:Department");
            emitOrgChanged("department");
        }
        if (changed.length) emitOrgChanged("user");

        return { updated: changed.length };
    },

    async updateOwnProfile(id: string, input: UpdateOwnProfileInput, role: string) {
        const before = await getSafeById(id);
        assertFound(before);

        if (!isAdminOrPc(role)) {
            if (input.weekOffDays !== undefined && !sameDays(input.weekOffDays, before.weekOffDays)) {
                throw AppError.forbidden("Your days off are set by an admin or PC. Ask them to change them.");
            }
            if (input.phone !== undefined && (input.phone ?? null) !== (before.phone ?? null)) {
                throw AppError.forbidden("Your phone number links your WhatsApp account, so an admin or PC sets it. Ask them to change it.");
            }
        }

        if (input.phone) await assertPhoneAvailable(input.phone, id);

        try {
            await db.update(users).set({ ...input, updatedAt: new Date() }).where(eq(users.id, id));
        } catch (err) {
            throw mapDuplicateUserError(err);
        }

        const user = await getSafeById(id);
        assertFound(user);

        await auditService.record({
            entityType: "User",
            entityId: id,
            action: "UPDATE",
            actorId: id,
            before: userSnapshot(before),
            after: userSnapshot(user),
        });

        if (!sameDays(user.weekOffDays, before.weekOffDays)) {
            await refreshLiveChecklistsForUsers([id], `${id} changing their week off`);
        }

        return user;
    },

    async changeOwnPassword(id: string, currentPassword: string, newPassword: string) {
        const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
        assertFound(user, 'User not found');

        const valid = await comparePassword(currentPassword, user.passwordHash);
        if (!valid) throw AppError.badRequest('Current password is incorrect');

        await applyPasswordChange(id, await hashPassword(newPassword), { actorId: id, email: user.email }, false);
    },

    async remove(id: string, actorId: string) {
        const user = await getSafeById(id);
        assertFound(user);
        if (id === actorId) throw AppError.badRequest("You can't delete your own account.");

        try {
            await db.transaction(async (tx) => {
                if (user.role === 'ADMIN' && user.isActive) await assertAnotherActiveAdmin(tx, [id]);

                await tx.delete(refreshTokens).where(eq(refreshTokens.userId, id));
                await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, id));
                await tx.delete(notifications).where(eq(notifications.recipientId, id));
                await tx.delete(users).where(eq(users.id, id));

                await auditService.recordInTx(tx, {
                    entityType: "User",
                    entityId: id,
                    action: "DELETE",
                    actorId,
                    before: userSnapshot(user),
                });
            });
        } catch (err) {
            if (isReferencedError(err)) {
                throw AppError.conflict(
                    `${user.firstName} has records in the system (tickets, tasks, checklists or audits), so they can't be deleted. ` +
                    "Deactivate them instead: they keep their name on old records and can no longer log in.",
                );
            }
            throw err;
        }

        unlinkAvatarFile(user.avatarUrl);
        disconnectUserSockets(id);
        emitOrgChanged("user", id);

        return user;
    },

    async resetPassword(id: string, newPassword: string, actorId: string) {
        const user = await getSafeById(id);
        assertFound(user);

        await applyPasswordChange(id, await hashPassword(newPassword), { actorId, email: user.email }, true);
    },

    async setAvatar(id: string, url: string, actorId: string) {
        const user = await getSafeById(id);
        if (!user) {
            unlinkAvatarFile(url);
            throw AppError.notFound('User not found');
        }

        try {
            await db.update(users).set({ avatarUrl: url, updatedAt: new Date() }).where(eq(users.id, id));
        } catch (err) {
            unlinkAvatarFile(url);
            throw err;
        }
        if (user.avatarUrl && user.avatarUrl !== url) unlinkAvatarFile(user.avatarUrl);

        const updated = await getSafeById(id);
        assertFound(updated);

        await auditService.record({
            entityType: "User",
            entityId: id,
            action: "UPDATE",
            actorId,
            before: { avatarUrl: user.avatarUrl },
            after: { avatarUrl: url },
        });

        return updated;
    },

    async removeAvatar(id: string, actorId: string) {
        const user = await getSafeById(id);
        assertFound(user);
        if (!user.avatarUrl) return user;

        await db.update(users).set({ avatarUrl: null, updatedAt: new Date() }).where(eq(users.id, id));
        unlinkAvatarFile(user.avatarUrl);

        const updated = await getSafeById(id);
        assertFound(updated);

        await auditService.record({
            entityType: "User",
            entityId: id,
            action: "UPDATE",
            actorId,
            before: { avatarUrl: user.avatarUrl },
            after: { avatarUrl: null },
        });

        return updated;
    },

    async listAssignable(user: AccessTokenPayload, departmentId?: string, storeId?: string, storeIds?: string[]) {
        const isScoped = !isAdminOrPc(user.role);
        const effectiveDepartmentId = isOwnScopeRole(user.role) && departmentId !== user.departmentId ? undefined : departmentId
        const effectiveStoreId = isScoped && storeId !== user.storeId ? undefined : storeId
        const effectiveStoreIds = storeIds?.length
            ? (isScoped ? storeIds.filter((id) => id === user.storeId) : storeIds)
            : undefined

        const conditions = [eq(users.isActive, true), ne(users.role, "OWNER")];
        if (effectiveDepartmentId) conditions.push(eq(users.departmentId, effectiveDepartmentId))
        if (effectiveStoreIds?.length) conditions.push(inArray(users.storeId, effectiveStoreIds))
        else if (effectiveStoreId) conditions.push(eq(users.storeId, effectiveStoreId))

        if (isScoped && !effectiveDepartmentId && !effectiveStoreId && !effectiveStoreIds?.length) {
            const onConditions = [eq(users.id, user.sub)];
            if (user.departmentId) onConditions.push(isDepartmentHeadRole(user.role) ? inTeamOf(users.departmentId, user.departmentId) : eq(users.departmentId, user.departmentId))
            const ownStoreIds = [...(user.storeId ? [user.storeId] : []), ...await managedStoreIdsOf(user.sub)]
            if (ownStoreIds.length) onConditions.push(inArray(users.storeId, ownStoreIds))

            conditions.push(or(...onConditions)!)
        }

        return db.select({
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            email: users.email,
            role: users.role,
            departmentId: users.departmentId,
            storeId: users.storeId,
            avatarUrl: users.avatarUrl,
            occupation: occupations.name,
        })
            .from(users)
            .leftJoin(occupations, eq(occupations.id, users.occupationId))
            .where(and(...conditions))
            .orderBy(asc(users.firstName), asc(users.lastName), asc(users.id));
    },

    async presence() {
        const [rows, onlineIds] = await Promise.all([
            db.select({ id: users.id, lastActiveAt: users.lastActiveAt }).from(users),
            presenceService.getOnlineUserIds(),
        ]);

        return rows.map((r) => ({
            id: r.id,
            online: onlineIds.has(r.id),
            lastActiveAt: r.lastActiveAt,
        }));
    },
};
