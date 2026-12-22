CREATE TABLE "cities" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cities_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"state" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "location" geography(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography) STORED;--> statement-breakpoint
CREATE UNIQUE INDEX "cities_name_state_lower_idx" ON "cities" USING btree (lower("name"),lower("state"));--> statement-breakpoint
CREATE INDEX "providers_location_gist_idx" ON "providers" USING gist ("location");