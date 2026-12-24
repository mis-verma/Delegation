-- A critical checklist its people missed can still be completed by their department head for some days more.
ALTER TABLE `ChecklistDefinition` ADD `isCritical` boolean NOT NULL DEFAULT false, ADD `headGraceDays` int NOT NULL DEFAULT 5;
--> statement-breakpoint
ALTER TABLE `ChecklistInstance` ADD `isCritical` boolean NOT NULL DEFAULT false, ADD `headGraceDays` int NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX `ChecklistInstance_isCritical_periodStart_idx` ON `ChecklistInstance` (`isCritical`, `periodStart`);
--> statement-breakpoint
CREATE TABLE `ChecklistInstanceHeadAlarm` (
	`id` varchar(191) NOT NULL,
	`instanceId` varchar(191) NOT NULL,
	`userId` varchar(191) NOT NULL,
	`rungAt` datetime NOT NULL,
	`snoozedUntil` datetime,
	CONSTRAINT `ChecklistInstanceHeadAlarm_id` PRIMARY KEY(`id`),
	CONSTRAINT `ChecklistInstanceHeadAlarm_instanceId_userId_key` UNIQUE(`instanceId`, `userId`),
	CONSTRAINT `ChklistHeadAlarm_instanceId_fk` FOREIGN KEY (`instanceId`) REFERENCES `ChecklistInstance`(`id`) ON DELETE cascade,
	CONSTRAINT `ChklistHeadAlarm_userId_fk` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ChecklistInstanceHeadAlarm_userId_idx` ON `ChecklistInstanceHeadAlarm` (`userId`);
--> statement-breakpoint
-- Every weekly or longer checklist an Accounts department fills starts out critical; an admin can switch any of them off.
UPDATE `ChecklistDefinition` d
JOIN (
	SELECT DISTINCT a.`definitionId` FROM `ChecklistDefinitionAssignee` a
	JOIN `User` u ON u.`id` = a.`userId`
	JOIN `Department` dep ON dep.`id` = u.`departmentId`
	LEFT JOIN `Department` parent ON parent.`id` = dep.`parentId`
	WHERE dep.`shortName` LIKE 'Account%' OR parent.`shortName` LIKE 'Account%'
) accounts ON accounts.`definitionId` = d.`id`
SET d.`isCritical` = true
WHERE d.`recurrence` NOT IN ('DAILY', 'ONE_TIME') AND d.`deletedAt` IS NULL;
--> statement-breakpoint
UPDATE `ChecklistInstance` i
JOIN `ChecklistDefinition` d ON d.`id` = i.`definitionId`
SET i.`isCritical` = true, i.`headGraceDays` = d.`headGraceDays`
WHERE d.`isCritical` = true AND i.`recurrence` NOT IN ('DAILY', 'ONE_TIME') AND i.`verificationStatus` IN ('NOT_SUBMITTED', 'REJECTED');
