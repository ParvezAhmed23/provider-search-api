CREATE INDEX "providers_city_lower_idx" ON "providers" USING btree (lower("city"));--> statement-breakpoint
CREATE INDEX "providers_state_lower_idx" ON "providers" USING btree (lower("state"));