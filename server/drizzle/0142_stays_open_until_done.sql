-- A weekly or monthly checklist that stays open until it is submitted, and holds back the next one until then.
ALTER TABLE `ChecklistDefinition` ADD `staysOpen` boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE `ChecklistInstance` ADD `staysOpen` boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE INDEX `ChecklistInstance_staysOpen_verificationStatus_idx` ON `ChecklistInstance` (`staysOpen`, `verificationStatus`);
