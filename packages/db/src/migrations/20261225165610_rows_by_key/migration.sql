-- A table with a key of several columns stores that key twice, and each copy
-- counts as a written row. WITHOUT ROWID stores it once.
-- Not for `deliveries`: a row lost during the copy would be an event never sent.
CREATE TABLE `attempts_by_key` (
	`event_id` text NOT NULL,
	`app_id` text NOT NULL,
	`number` integer NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`http_status` integer,
	`error` text,
	`reply` text,
	`replay_id` text,
	CONSTRAINT `attempts_pk` PRIMARY KEY(`event_id`, `app_id`, `number`)
) WITHOUT ROWID;
--> statement-breakpoint
INSERT INTO `attempts_by_key` (`event_id`, `app_id`, `number`, `started_at`, `finished_at`, `http_status`, `error`, `reply`, `replay_id`)
SELECT `event_id`, `app_id`, `number`, `started_at`, `finished_at`, `http_status`, `error`, `reply`, `replay_id` FROM `attempts`;
--> statement-breakpoint
DROP TABLE `attempts`;
--> statement-breakpoint
ALTER TABLE `attempts_by_key` RENAME TO `attempts`;
--> statement-breakpoint
CREATE TABLE `outage_events_by_key` (
	`outage_id` text NOT NULL,
	`event_id` text NOT NULL,
	CONSTRAINT `outage_events_pk` PRIMARY KEY(`outage_id`, `event_id`),
	CONSTRAINT `fk_outage_events_outage_id_outages_id_fk` FOREIGN KEY (`outage_id`) REFERENCES `outages`(`id`),
	CONSTRAINT `fk_outage_events_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`)
) WITHOUT ROWID;
--> statement-breakpoint
INSERT INTO `outage_events_by_key` (`outage_id`, `event_id`)
SELECT `outage_id`, `event_id` FROM `outage_events`;
--> statement-breakpoint
DROP TABLE `outage_events`;
--> statement-breakpoint
ALTER TABLE `outage_events_by_key` RENAME TO `outage_events`;
--> statement-breakpoint
CREATE INDEX `outage_events_by_event` ON `outage_events` (`event_id`);
