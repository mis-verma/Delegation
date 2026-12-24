-- A store is the parent and its departments sit inside it. `shortName` is the department's own name ("Sales");
-- `name` stays the full, unique one ("Sales · Rohru") and is built from the two.
ALTER TABLE `Department` ADD `shortName` varchar(191);--> statement-breakpoint
UPDATE `Department` SET `shortName` = `name`;--> statement-breakpoint
-- "Accounts – Rohru" with no store picked belongs to the store it names. The longest store name wins.
UPDATE `Department` d SET d.`storeId` = (
    SELECT s.`id` FROM `Store` s
    WHERE (RIGHT(TRIM(TRAILING ')' FROM d.`name`), CHAR_LENGTH(s.`name`)) = s.`name`
            AND RIGHT(TRIM(LEFT(TRIM(TRAILING ')' FROM d.`name`), CHAR_LENGTH(TRIM(TRAILING ')' FROM d.`name`)) - CHAR_LENGTH(s.`name`))), 1) IN ('-', '–', '—', '·', '|', '/', ',', ':', '('))
        OR (LEFT(d.`name`, CHAR_LENGTH(s.`name`)) = s.`name`
            AND LEFT(TRIM(SUBSTRING(d.`name`, CHAR_LENGTH(s.`name`) + 1)), 1) IN ('-', '–', '—', '·', '|', '/', ',', ':'))
    ORDER BY CHAR_LENGTH(s.`name`) DESC, s.`id` LIMIT 1
) WHERE d.`storeId` IS NULL;--> statement-breakpoint
-- Take the store out of the name: after it, then before it, with a dash or bracket, then with only a space.
UPDATE `Department` d JOIN `Store` s ON s.`id` = d.`storeId`
SET d.`shortName` = TRIM(LEFT(TRIM(LEFT(TRIM(TRAILING ')' FROM d.`name`), CHAR_LENGTH(TRIM(TRAILING ')' FROM d.`name`)) - CHAR_LENGTH(s.`name`))), CHAR_LENGTH(TRIM(LEFT(TRIM(TRAILING ')' FROM d.`name`), CHAR_LENGTH(TRIM(TRAILING ')' FROM d.`name`)) - CHAR_LENGTH(s.`name`)))) - 1))
WHERE RIGHT(TRIM(TRAILING ')' FROM d.`name`), CHAR_LENGTH(s.`name`)) = s.`name`
    AND RIGHT(TRIM(LEFT(TRIM(TRAILING ')' FROM d.`name`), CHAR_LENGTH(TRIM(TRAILING ')' FROM d.`name`)) - CHAR_LENGTH(s.`name`))), 1) IN ('-', '–', '—', '·', '|', '/', ',', ':', '(');--> statement-breakpoint
UPDATE `Department` d JOIN `Store` s ON s.`id` = d.`storeId`
SET d.`shortName` = TRIM(SUBSTRING(TRIM(SUBSTRING(d.`name`, CHAR_LENGTH(s.`name`) + 1)), 2))
WHERE d.`shortName` = d.`name` AND LEFT(d.`name`, CHAR_LENGTH(s.`name`)) = s.`name`
    AND LEFT(TRIM(SUBSTRING(d.`name`, CHAR_LENGTH(s.`name`) + 1)), 1) IN ('-', '–', '—', '·', '|', '/', ',', ':');--> statement-breakpoint
UPDATE `Department` d JOIN `Store` s ON s.`id` = d.`storeId`
SET d.`shortName` = TRIM(IF(RIGHT(d.`name`, CHAR_LENGTH(s.`name`) + 1) = CONCAT(' ', s.`name`), LEFT(d.`name`, CHAR_LENGTH(d.`name`) - CHAR_LENGTH(s.`name`)), SUBSTRING(d.`name`, CHAR_LENGTH(s.`name`) + 1)))
WHERE d.`shortName` = d.`name` AND (RIGHT(d.`name`, CHAR_LENGTH(s.`name`) + 1) = CONCAT(' ', s.`name`) OR LEFT(d.`name`, CHAR_LENGTH(s.`name`) + 1) = CONCAT(s.`name`, ' '));--> statement-breakpoint
-- Two departments of one store that would end up with the same name both keep the one they had.
UPDATE `Department` d JOIN (
    SELECT `storeId`, `shortName` FROM `Department` WHERE `storeId` IS NOT NULL GROUP BY `storeId`, `shortName` HAVING COUNT(*) > 1
) twice ON twice.`storeId` = d.`storeId` AND twice.`shortName` = d.`shortName`
SET d.`shortName` = d.`name`;--> statement-breakpoint
UPDATE `Department` SET `shortName` = `name` WHERE `shortName` = '';--> statement-breakpoint
UPDATE `Department` d JOIN `Store` s ON s.`id` = d.`storeId`
LEFT JOIN (SELECT `id`, `name` FROM `Department`) taken ON taken.`name` = CONCAT(d.`shortName`, ' · ', s.`name`) AND taken.`id` <> d.`id`
SET d.`name` = CONCAT(d.`shortName`, ' · ', s.`name`)
WHERE taken.`id` IS NULL AND CHAR_LENGTH(d.`shortName`) + CHAR_LENGTH(s.`name`) + 3 <= 191;--> statement-breakpoint
ALTER TABLE `Department` MODIFY `shortName` varchar(191) NOT NULL;
