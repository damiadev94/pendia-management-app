-- Written by hand, not as drizzle-kit generated it: its table rebuild runs inside the
-- migrator's transaction, where PRAGMA foreign_keys=OFF does nothing, so dropping the old tasks table
-- would fire ON DELETE SET NULL on inbox.task_id. ADD COLUMN keeps every row in place.
-- The checks live on the new columns (SQLite allows them to read other columns); the
-- snapshot records them as table checks, which is what a future rebuild would create.
ALTER TABLE `tasks` ADD `kind` text DEFAULT 'paso' NOT NULL
	CONSTRAINT "tasks_kind_ok" CHECK("kind" in ('paso','estadio'))
	CONSTRAINT "tasks_stage_shape" CHECK("kind" = 'paso' or ("planned_for" is null and "is_top" = 0 and "estimated_minutes" is null));--> statement-breakpoint
ALTER TABLE `tasks` ADD `parent_id` integer REFERENCES `tasks`(`id`) ON DELETE cascade
	CONSTRAINT "tasks_stage_without_parent" CHECK("parent_id" is null or "kind" = 'paso')
	CONSTRAINT "tasks_stage_in_project" CHECK(("kind" = 'paso' and "parent_id" is null) or "project_id" is not null);--> statement-breakpoint
CREATE INDEX `tasks_parent_idx` ON `tasks` (`parent_id`,`done_at`,`position`);
