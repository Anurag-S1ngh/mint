CREATE TABLE `sandbox_keys` (
	`hash` text PRIMARY KEY,
	`sandbox_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_sandbox_keys_sandbox_id_sandboxes_id_fk` FOREIGN KEY (`sandbox_id`) REFERENCES `sandboxes`(`id`)
);
--> statement-breakpoint
CREATE TABLE `sandboxes` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_used_at` integer NOT NULL,
	`closed_at` integer,
	`alert_url` text,
	`network` text
);
--> statement-breakpoint
CREATE TABLE `usage` (
	`sandbox_id` text NOT NULL,
	`day` text NOT NULL,
	`events` integer DEFAULT 0 NOT NULL,
	`bytes` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `usage_pk` PRIMARY KEY(`sandbox_id`, `day`),
	CONSTRAINT `fk_usage_sandbox_id_sandboxes_id_fk` FOREIGN KEY (`sandbox_id`) REFERENCES `sandboxes`(`id`)
);
--> statement-breakpoint
ALTER TABLE `apps` ADD `sandbox_id` text REFERENCES sandboxes(id);--> statement-breakpoint
ALTER TABLE `apps` ADD `test_mode` text;--> statement-breakpoint
ALTER TABLE `apps` ADD `test_mode_at` integer;--> statement-breakpoint
ALTER TABLE `replays` ADD `sandbox_id` text REFERENCES sandboxes(id);--> statement-breakpoint
ALTER TABLE `senders` ADD `sandbox_id` text REFERENCES sandboxes(id);--> statement-breakpoint
ALTER TABLE `senders` ADD `address_key` text;--> statement-breakpoint
CREATE INDEX `apps_by_sandbox` ON `apps` (`sandbox_id`);--> statement-breakpoint
CREATE INDEX `apps_failing` ON `apps` (`failing_since`) WHERE "apps"."failing_since" is not null;--> statement-breakpoint
CREATE INDEX `apps_test_mode_changed` ON `apps` (`test_mode_at`) WHERE "apps"."test_mode" <> 'ok';--> statement-breakpoint
CREATE INDEX `events_by_time` ON `events` (`source`,`received_at`);--> statement-breakpoint
CREATE INDEX `outage_events_by_event` ON `outage_events` (`event_id`);--> statement-breakpoint
CREATE INDEX `replay_events_by_event` ON `replay_events` (`event_id`);--> statement-breakpoint
CREATE INDEX `replay_events_queued` ON `replay_events` (`app_id`) WHERE "replay_events"."status" = 'queued';--> statement-breakpoint
CREATE INDEX `replays_by_sandbox` ON `replays` (`sandbox_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `sandbox_keys_by_sandbox` ON `sandbox_keys` (`sandbox_id`);--> statement-breakpoint
CREATE INDEX `sandboxes_by_age` ON `sandboxes` (`created_at`);--> statement-breakpoint
CREATE INDEX `sender_alerts_unsent` ON `sender_alerts` (`source`) WHERE "sender_alerts"."sent_at" is null and "sender_alerts"."skipped_at" is null;--> statement-breakpoint
CREATE INDEX `senders_by_sandbox` ON `senders` (`sandbox_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `senders_by_address` ON `senders` (`address_key`);--> statement-breakpoint
CREATE INDEX `senders_holding` ON `senders` (`source`) WHERE "senders"."held_count" > 0;--> statement-breakpoint
INSERT INTO `sandboxes` (`id`, `kind`, `created_at`, `last_used_at`) VALUES ('owner', 'owner', unixepoch() * 1000, unixepoch() * 1000);
--> statement-breakpoint
UPDATE `apps` SET `sandbox_id` = 'owner';
--> statement-breakpoint
UPDATE `senders` SET `sandbox_id` = 'owner';
--> statement-breakpoint
UPDATE `replays` SET `sandbox_id` = 'owner';
--> statement-breakpoint
UPDATE `apps` SET `test_mode` = 'ok', `test_mode_at` = unixepoch() * 1000, `url` = substr(`url`, 1, length(`url`) - 3) || '/app/' || `id` WHERE `url` LIKE '%/ok';
--> statement-breakpoint
UPDATE `apps` SET `test_mode` = CASE WHEN `url` LIKE '%/fail' THEN 'fail' ELSE 'slow' END, `test_mode_at` = unixepoch() * 1000, `url` = substr(`url`, 1, length(`url`) - 5) || '/app/' || `id` WHERE `url` LIKE '%/fail' OR `url` LIKE '%/slow';
