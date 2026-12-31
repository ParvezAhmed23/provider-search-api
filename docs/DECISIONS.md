# Decision Log

## 001: Web framework, Express 5

- **Context:** Need an HTTP framework for a small, I/O-bound REST API backed by Postgres.
- **Options considered:** Express 5, Fastify 5, NestJS.
- **Choice and why:** Express 5. Latency is dominated by DB queries, so Fastify's raw throughput advantage wouldn't show up. Express is the most widely deployed, so the patterns transfer to most teams. v5 handles rejected promises in async handlers natively. NestJS adds DI and decorators, which is too much structure for this size.
- **Trade-off accepted:** No built-in schema validation or serialization (we add zod). Lower raw throughput. Would revisit if profiling showed the framework or serialization as the hot path.

## 002: TypeScript version, pin 6.0.x

- **Context:** npm installed TypeScript 7 (the Go-native compiler) by default. Installing typescript-eslint failed with ERESOLVE: its peer range is TypeScript >=4.8.4 <6.1.0.
- **Options considered:** (a) Stay on TS 7 and drop type-aware linting. (b) Force install with --legacy-peer-deps. (c) Pin TS ~6.0.
- **Choice and why:** (c). Keeps a supported lint toolchain. (b) only hides the conflict and risks lint crashes later. (a) gives up lint rules for a compile speed we don't need in a small repo.
- **Trade-off accepted:** We miss TS 7's much faster compiles. Revisit once typescript-eslint supports TS 7.

## 003: Module system and TypeScript execution

- **Context:** A Node 24 + TypeScript project needs a module format and a way to run TS in dev, CI and production.
- **Options considered:**
  - Modules: ESM ("type": "module") vs CommonJS.
  - Execution: tsc build + node; tsx (esbuild-based, strips types); Node's built-in type stripping.
- **Choice and why:**
  - ESM with module/moduleResolution NodeNext. It's the JavaScript standard, new libraries ship ESM-first, and NodeNext makes TypeScript follow Node's real resolution rules.
  - tsx watch for dev (instant reloads). tsc --noEmit as a separate type-check step (in CI). tsc build to dist/ for production, so prod runs plain JS with no TS tooling.
  - Not Node's built-in stripping: it doesn't support some TS syntax (e.g. enums) and, like tsx, doesn't type-check.
- **Trade-off accepted:** Relative imports need a .js extension inside .ts files (TS doesn't rewrite paths). Neither tsx nor the runtime checks types, so type errors are only caught by the editor and the CI typecheck step, and that step must not be skipped.

## 004: Linting and formatting

- **Context:** Need consistent style and early detection of likely bugs, enforced the same way locally and in CI.
- **Options considered:** ESLint + Prettier; Biome (single Rust tool); ESLint alone with style rules.
- **Choice and why:** ESLint (flat config, typescript-eslint) for correctness, Prettier for formatting, eslint-config-prettier to switch off overlapping rules. It's the industry default with the widest rule and plugin ecosystem, so the setup transfers to most teams. Splitting "is this a bug?" from "how does it look?" keeps lint output meaningful.
- **Trade-off accepted:** Two tools and more config than Biome, and slower runs, which don't matter at this repo size. Lint tooling also constrains the TypeScript version (see 002).

## 005: Database access, Drizzle ORM

- **Context:** Search needs complex SQL (Haversine distance, GROUP BY/HAVING for "match all services").
- **Options considered:** Prisma, Drizzle, raw SQL with pg.
- **Choice and why:** Drizzle. Its query builder reads like SQL, schema is in TypeScript, and it generates readable SQL migrations. Complex queries stay type-safe without raw-SQL escape hatches.
- **Trade-off accepted:** Smaller community than Prisma and less common in job listings. Raw pg would give more control but means hand-writing types and migrations.

## 006: Pagination, offset-based

- **Context:** Search results need paging. One city has tens of providers, not millions.
- **Options considered:** Offset (LIMIT/OFFSET), cursor (keyset, "after id X").
- **Choice and why:** Offset. Simple, supports page numbers, fast enough at this data size. Stable sort (company_name, id) prevents duplicates or gaps between pages.
- **Trade-off accepted:** Slow for very deep pages and rows can shift if data changes mid-browse. Would switch to cursor for infinite scroll or large tables.

## 007: Geo search, PostGIS

- **Context:** Fallback search needs "providers within X km", nearest first.
- **Options considered:** Haversine in plain SQL + bounding box; PostGIS; distance in Node.
- **Choice and why:** PostGIS (geography type, GiST index, ST_DWithin). Purpose-built, index does bounding-box filtering then exact distance, scales well. Node rejected: loads every row and blocks the event loop.
- **Trade-off accepted:** Needs the PostGIS image locally and the extension in CI and RDS. Distance maths is hidden, so I made sure I understand what the index does underneath.

## 008: Admin authentication, API key + soft delete

- **Context:** Search is public; create/update/delete must be restricted. One kind of admin, no user accounts.
- **Options considered:** API key in a header; JWT with a login endpoint; a managed identity provider.
- **Choice and why:** API key (x-api-key header, timing-safe compare, stored in env). Simplest thing that secures three endpoints. DELETE is a soft delete (is_active = false) so history is kept and mistakes can be undone.
- **Trade-off accepted:** One shared key: no per-admin identity or audit trail, and a leak means rotating it for everyone. Would move to JWT/identity provider with multiple admins or roles.

## 009: Testing approach, Vitest + separate test database

- **Context:** Need fast unit tests for logic and real integration tests for HTTP + SQL, runnable locally and in CI.
- **Options considered:** Vitest vs Jest. Test DB isolation: separate DB seeded once; truncate before each test; transaction rollback; fresh container per run (Testcontainers).
- **Choice and why:** Vitest (native TS + ESM, Jest-compatible API). Service takes its repository as a parameter (factory), so fallback logic is unit-tested with fakes. Integration tests use Supertest against a separate providers_test DB, migrated and seeded once per run with the deterministic seed.
- **Trade-off accepted:** Test files share one database, so they run one at a time and write-tests must only check their own data. Coverage (71% lines) shows what ran, not what was checked properly.

## 010: Containers, multi-stage Docker + Compose

- **Context:** Make the app run the same everywhere (laptop, CI, AWS) and remove "works on my machine" issues (e.g. the Node 20/24 PATH mix-up).
- **Options considered:** Single-stage vs multi-stage image; node:24 (Debian) vs node:24-alpine; seeding via host script vs a Compose service.
- **Choice and why:** Multi-stage on node:24-alpine, running as non-root `node`. Migrations run in a one-off container using drizzle-orm's migrator (no dev tools in prod image). Compose starts db → migrate → seed → api using healthchecks and completion conditions. Measured: 147 MB → 67 MB compressed (~54% smaller).
- **Trade-off accepted:** Alpine uses musl instead of glibc, which can break some native packages (none used here). Seed resets data on every `up`, fine for dev only.

## 011 – CI with GitHub Actions + branch protection

**Decision:** GitHub Actions runs format, lint, typecheck, tests (against a
postgis/postgis:18-3.7 service container) and a Docker build on every PR and
push to main. A ruleset on main requires a PR and both checks to pass.

**Why:** Catch breakage before it reaches main. Real PostGIS because the core
search logic is SQL; a mock would test nothing that matters.

**Alternatives:** docker compose in CI (slower, more moving parts); mocked DB
(misses SQL bugs).

**Audit policy:** CI fails on high/critical vulns in production deps
(`npm audit --omit=dev --audit-level=high`). Dev-only issues reviewed by hand.
Accepted: esbuild advisory via drizzle-kit's @esbuild-kit (dev-only, affects
esbuild's dev server which we don't use; fix needs drizzle-kit 1.0 beta).
