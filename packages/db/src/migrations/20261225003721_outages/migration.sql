CREATE TABLE `alerts` (
	`id` text PRIMARY KEY,
	`outage_id` text NOT NULL,
	`app_id` text NOT NULL,
	`kind` text NOT NULL,
	`text` text NOT NULL,
	`created_at` integer NOT NULL,
	`next_try_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`sent_at` integer,
	`skipped_at` integer,
	`last_error` text,
	CONSTRAINT `fk_alerts_outage_id_outages_id_fk` FOREIGN KEY (`outage_id`) REFERENCES `outages`(`id`),
	CONSTRAINT `fk_alerts_app_id_apps_id_fk` FOREIGN KEY (`app_id`) REFERENCES `apps`(`id`)
);
--> statement-breakpoint
CREATE TABLE `outage_events` (
	`outage_id` text NOT NULL,
	`event_id` text NOT NULL,
	CONSTRAINT `outage_events_pk` PRIMARY KEY(`outage_id`, `event_id`),
	CONSTRAINT `fk_outage_events_outage_id_outages_id_fk` FOREIGN KEY (`outage_id`) REFERENCES `outages`(`id`),
	CONSTRAINT `fk_outage_events_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`)
);
--> statement-breakpoint
CREATE TABLE `outages` (
	`id` text PRIMARY KEY,
	`app_id` text NOT NULL,
	`kind` text NOT NULL,
	`started_at` integer NOT NULL,
	`recovered_at` integer,
	`settled_at` integer,
	CONSTRAINT `fk_outages_app_id_apps_id_fk` FOREIGN KEY (`app_id`) REFERENCES `apps`(`id`)
);
--> statement-breakpoint
ALTER TABLE `deliveries` ADD `stopped_at` integer;--> statement-breakpoint
CREATE INDEX `deliveries_stopped` ON `deliveries` (`app_id`,`stopped_at`) WHERE "deliveries"."status" = 'needs_you';--> statement-breakpoint
CREATE UNIQUE INDEX `alerts_once` ON `alerts` (`outage_id`,`kind`);--> statement-breakpoint
CREATE INDEX `alerts_unsent` ON `alerts` (`app_id`,`next_try_at`) WHERE "alerts"."sent_at" is null and "alerts"."skipped_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `outages_one_unsettled` ON `outages` (`app_id`,`kind`) WHERE "outages"."settled_at" is null;--> statement-breakpoint
CREATE INDEX `outages_by_app` ON `outages` (`app_id`,`started_at`);