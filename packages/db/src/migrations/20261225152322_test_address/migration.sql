ALTER TABLE `senders` ADD `kind` text DEFAULT 'stripe' NOT NULL;--> statement-breakpoint
INSERT INTO `senders` (`source`, `sandbox_id`, `kind`, `address_key`) SELECT 'test_' || `id`, `id`, 'test', lower(hex(randomblob(32))) FROM `sandboxes` WHERE `kind` = 'demo';
--> statement-breakpoint
INSERT INTO `app_sources` (`source`, `app_id`, `chosen_at`) SELECT 'test_' || `sandbox_id`, `id`, 0 FROM `apps` WHERE `test_mode` IS NOT NULL AND `sandbox_id` IN (SELECT `id` FROM `sandboxes` WHERE `kind` = 'demo');
