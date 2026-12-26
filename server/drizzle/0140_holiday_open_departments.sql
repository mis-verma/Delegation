-- The departments that still work on a holiday. Empty means everyone is off.
ALTER TABLE `Holiday` ADD `openDepartmentIds` json NOT NULL DEFAULT ('[]');
