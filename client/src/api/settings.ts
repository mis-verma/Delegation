import { apiFetch } from "./http";
import type { CategoryPriority } from "./categories";

export type Settings = {
    defaultTatHours : number;
    maxUploadSizeMb : number;
    maxUploadFiles : number;
    allowedImageTypes : string[];
    maintenanceMode : boolean;
    maintenanceMessage : string | null;
    notifyTaskDeadlineReminders : boolean;
    notifyChecklistOverdueReminders : boolean;
    checklistAlarmTimes : string[];
    liveOnlyAttachments : boolean;
    requireAdminLoginCode : boolean;
    emailConfigured? : boolean;
    accessTokenExpiresMinutes : number;
    refreshTokenExpiresDays : number;
    orgName : string;
    logoUrl : string | null;
    androidAppUrl : string | null;
    iosAppUrl : string | null;
    auditRetentionDays : number;
    checklistAuditRetentionDays : number;
    notificationRetentionDays : number;
    inboundMessageRetentionDays : number;
    autoCloseDays : number;
    employeeIdPrefix : string;
    categoryDepartmentId : string | null;
    categoryPriority : CategoryPriority | null;
    categoryTatHours : number | null;
    categoryHeadWhenBlank : boolean;
}

export type PublicSettings = Pick<Settings, 'maintenanceMode' | 'maintenanceMessage' | 'orgName' | 'logoUrl' | 'androidAppUrl' | 'iosAppUrl' | 'liveOnlyAttachments'>
    & Partial<Pick<Settings, 'maxUploadSizeMb' | 'maxUploadFiles'>>
    & { orgTimezoneOffsetMinutes? : number };

export type ApiResponse<T> = { success : boolean; data : T};
export type UpdateSettingsPayload = Partial<Settings> & { loginCodeProof? : string };

export const settingApi = {
    get : () => apiFetch<ApiResponse <Settings>>('/settings'),

    sendLoginCodeTest : () =>
        apiFetch<ApiResponse<{ sentTo : string }>>('/settings/login-code/test', { method : "POST" }).then((r) => r.data),

    update : (payload : UpdateSettingsPayload) =>
        apiFetch<ApiResponse <Settings>>('/settings', {method : "PATCH", body: JSON.stringify(payload)}),

    status : () => apiFetch<ApiResponse <PublicSettings>>('/settings/status'),

    uploadLogo : (file : File) => {
        const formData = new FormData();
        formData.append('logo', file);
        return apiFetch<ApiResponse <Settings>>('/settings/logo', { method: 'POST', body: formData });
    },

    removeLogo : () => apiFetch<ApiResponse <Settings>>('/settings/logo', { method: 'DELETE' }),
}