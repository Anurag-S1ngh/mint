CREATE TABLE `sender_alerts` (
	`id` text PRIMARY KEY,
	`source` text NOT NULL,
	`kind` text NOT NULL,
	`since` integer NOT NULL,
	`text` text NOT NULL,
	`created_at` integer NOT NULL,
	`next_try_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`sent_at` integer,
	`skipped_at` integer,
	`last_error` text,
	CONSTRAINT `fk_sender_alerts_source_senders_source_fk` FOREIGN KEY (`source`) REFERENCES `senders`(`source`)
);
--> statement-breakpoint
CREATE TABLE `senders` (
	`source` text PRIMARY KEY,
	`secret` text,
	`secret_version` integer DEFAULT 0 NOT NULL,
	`held_count` integer DEFAULT 0 NOT NULL,
	`held_bytes` integer DEFAULT 0 NOT NULL,
	`refused_at` integer,
	`alert_from` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE `events` ADD `checked_version` integer;--> statement-breakpoint
ALTER TABLE `events` ADD `held_size` integer;--> statement-breakpoint
ALTER TABLE `events` ADD `duplicate_of` text;--> statement-breakpoint
CREATE INDEX `events_held` ON `events` (`source`,`checked_version`,`received_at`,`held_size`) WHERE "events"."verified_at" is null and "events"."duplicate_of" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `sender_alerts_once` ON `sender_alerts` (`source`,`kind`,`since`);--> statement-breakpoint
CREATE INDEX `sender_alerts_by_source` ON `sender_alerts` (`source`,`next_try_at`);
--> statement-breakpoint
INSERT INTO `senders` (`source`) VALUES ('stripe');
