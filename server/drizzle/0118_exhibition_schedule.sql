ALTER TABLE `ChecklistDefinition` ADD `endDate` datetime;
--> statement-breakpoint
ALTER TABLE `ChecklistDefinition` ADD `includeOnLeave` boolean DEFAULT false NOT NULL;
