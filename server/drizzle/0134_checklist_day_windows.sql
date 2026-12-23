-- Monthly, quarterly and yearly checklists open 5 days early and stay open 5 days late; weekly ones 3 and 3.
-- Only values still on the old defaults (3 early, 0 late) move, and only for checklists and for runs not yet past their due day.
UPDATE `ChecklistDefinition` SET `earlyDays` = 5 WHERE `recurrence` IN ('MONTHLY', 'QUARTERLY', 'YEARLY') AND `earlyDays` = 3;--> statement-breakpoint
UPDATE `ChecklistDefinition` SET `lateDays` = IF(`recurrence` = 'WEEKLY', 3, 5) WHERE `recurrence` IN ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY') AND `lateDays` = 0;--> statement-breakpoint
UPDATE `ChecklistInstance` SET `earlyDays` = 5 WHERE `recurrence` IN ('MONTHLY', 'QUARTERLY', 'YEARLY') AND `earlyDays` = 3 AND `periodStart` >= DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE));--> statement-breakpoint
UPDATE `ChecklistInstance` SET `lateDays` = IF(`recurrence` = 'WEEKLY', 3, 5) WHERE `recurrence` IN ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY') AND `lateDays` = 0 AND `periodStart` >= DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE));--> statement-breakpoint
-- Reminders already sent under the old rules are marked, so nobody gets the same one twice.
UPDATE `ChecklistInstance` SET `dueNoticeDaysLeft` = LEAST(`earlyDays`, IF(`recurrence` IN ('MONTHLY', 'QUARTERLY', 'YEARLY'), 5, 3)) WHERE `recurrence` NOT IN ('DAILY', 'ONE_TIME') AND `dueNoticeDaysLeft` IS NULL AND `upcomingNotifiedAt` IS NOT NULL;--> statement-breakpoint
UPDATE `ChecklistInstance` SET `dueNoticeDaysLeft` = -1 WHERE `recurrence` NOT IN ('DAILY', 'ONE_TIME') AND `overdueNotifiedAt` IS NOT NULL;
