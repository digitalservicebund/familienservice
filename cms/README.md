# Familienservice CMS (Strapi spike)

[very early stage]

A [Strapi 5](https://docs.strapi.io) instance to evaluate Strapi as the CMS for the Familienservice. For now this is a minimal setup without content types. Content types and the connection to the Astro frontend in `../web` follow in a separate PR.

## Getting started

Prerequisites (in addition to the ones in the root README):

- [Docker](https://docs.docker.com/get-docker/) for the local PostgreSQL

All commands run from the repository root:

```sh
pnpm install

# Once: create your local cms/.env from the example (cms/.env is not committed; -n keeps an existing one)
cp -n cms/.env.example cms/.env
# Fill the .env file with local development secrets only
# —> generate values with: `openssl rand -hex 32` (for example)

pnpm start:cms:db   # start PostgreSQL (docker compose, via op run)
pnpm start:cms      # start Strapi at http://localhost:1337/admin (via op run)
```

On the first start, Strapi asks you to create the first admin user.

`pnpm stop:cms:db` stops the database. The data stays in a Docker volume.

To start everything at once, use `pnpm start`. It starts the database, then runs Strapi (`start:cms`) and the frontend dev server (`start:web`) in parallel.

### Access: only with an API token or as an admin

There is no access without authentication:

- **REST API (`/api/…`):** only with an API token (`Authorization: Bearer <token>`). This project deliberately does not use the Users & Permissions plugin. Without it, there is no **Public** role whose permissions someone could open up in the admin, and no sign-up or login for end users.
- **Admin panel (`/admin`):** only for logged-in admin users.

Exception: files uploaded to the media library are served under `/uploads/…` to anyone who knows the URL.

The web app (`../web`) reads with a read-only API token. Create it once per environment (locally again after a database reset)

## How this setup works

### Created with the official init script

```sh
npx create-strapi@5.62.0 cms --typescript --dbclient postgres --no-example \
  --no-git-init --no-install --skip-cloud --use-pnpm --no-run
```

Changes compared to the generated project:

- Package name `@familienservice/cms`; part of the root pnpm workspace. The generated `pnpm-workspace.yaml` was removed, its `allowBuilds` moved to the root one.
- Removed `@strapi/plugin-cloud` and the `deploy` script (we do not use Strapi Cloud). Telemetry is disabled in `package.json` (`strapi.telemetryDisabled`).
- Removed `@strapi/plugin-users-permissions` and its secret `JWT_SECRET`: the REST API is only for API tokens (see above).
- Secrets via 1Password (see below), PostgreSQL via `docker-compose.yaml`.
- Formatted with oxfmt like the rest of the repository.

### Folder structure

| Path                   | Purpose                                                                                                    |
| :--------------------- | :--------------------------------------------------------------------------------------------------------- |
| `config/`              | Server, admin, database, API, middleware and plugin configuration. Values come from env vars or files.     |
| `src/api/<type>/`      | One folder per content type: `content-types/…/schema.json` (the model), routes, controllers, services.     |
| `src/index.ts`         | Lifecycle hooks: `register` (before init, sets the secrets) and `bootstrap` (before start, runs the seed). |
| `src/admin/`           | Admin panel customization. The `*.example.*` files show the options (e.g. German admin UI).                |
| `database/migrations/` | Optional custom DB migrations. Strapi creates and alters tables from the schemas itself.                   |
| `public/uploads/`      | Uploaded media (local provider). Not committed.                                                            |
| `seed/`                | Contents that Strapi creates on start if they are missing, see below.                                      |
| `types/generated/`     | TypeScript types Strapi generates from the schemas on `develop`. Committed, see below.                     |
| `Dockerfile`           | Production image, see below.                                                                               |

### Configuration and secrets: `.env.example`, `.env` and 1Password

- `cms/.env.example` is committed and lists all variables with example values.
- `cms/.env` is your local copy (`cp -n cms/.env.example cms/.env`) and ignored by Git. Adjust it locally as needed.
- `pnpm start:cms` runs `strapi develop`. Strapi also reads `.env` on its own, but values already present in the environment win.
- `pnpm start:cms:db` runs Docker Compose via `op run --env-file=.env` as well, so the database password reaches PostgreSQL resolved.

### Secrets: files in the cluster, `.env` locally

All secrets go through `getSecret(name)` from `src/utils/secretsAndEnvironmentVariables.ts`, which checks where Strapi runs:

- **Cluster:** reads the file `${SECRETS_FILE_PATH}/<name>`, e.g. `/etc/secrets/DATABASE_PASSWORD`. The cluster is detected by `KUBERNETES_SERVICE_HOST`, which Kubernetes sets in every container. Secrets must not be env vars there (Kyverno policy), so they are mounted as files.
- **Locally:** reads the env var `<name>` from `cms/.env`. Secrets there are 1Password references (`op://…`) that `op run` resolves, see `cms/.env.example`.

### Local database: PostgreSQL via Docker Compose

`docker-compose.yaml` runs PostgreSQL 17, reachable only on `127.0.0.1` (port `DATABASE_PORT`, default 5432), with the data in the volume `familienservice-cms_postgres-data`. It creates the database and the user from `DATABASE_NAME`, `DATABASE_USERNAME` and `DATABASE_PASSWORD`. Docker makes this user the owner of the database, so locally Strapi can create and alter tables.

PostgreSQL applies name, user and password only when the volume is initialized. If you change them, reset the database (this **deletes all local CMS data**):

```sh
docker compose -f cms/docker-compose.yaml down -v
```

### Checklisten-Detailseiten

The texts on the detail pages of the checklist steps (`/konfigurator/schritt/<id>`) are edited in Strapi. Everything else about a step stays in the code (`web/src/lib/konfigurator/data.ts`): title, deadlines, recommendations and the rules when it is shown.

- **`schluessel`** connects both: it must match `content` of the step in `data.ts`. Do not change it in Strapi. Steps that share a topic share one entry.
- **`name`** is only shown in Strapi, the page shows the title from the code.
- **Tips:** a quote in the text (`> …`, the quote button in the editor) becomes a box with the title "Tipp". Do not write "Tipp:" in it.
- **Headings** ("Wann?", "Wo?", "Unterlagen") are added by the page, and left out for empty fields.
- **Draft & publish:** a step only links to its detail page once the entry is published.

### Artikel and Familienleistungen

The contents of familienportal.de, in its structure: a Familienleistung is an overview page (`/familienleistungen/<slug>`), each of its questions is an Artikel with its own page (`/artikel/<slug>`).

- **Artikel:** title, text and `quelle`, the page on familienportal.de it was taken from (only shown in Strapi). An Artikel does not know where it is listed.
- **Artikelgruppen** of a Familienleistung: a heading and its Artikel, in the order shown. The same Artikel can be in several groups and Familienleistungen.
- **Checklisten-Detailseiten** can link any number of Artikel and Familienleistungen ("Mehr dazu").
- **Links between Artikel** in the texts are `/artikel/<slug>`, so do not change the slug of an Artikel.
- **Draft & publish:** unpublished Artikel are left out of the overviews. After publishing one again, also publish the Familienleistungen and Checklisten-Detailseiten that link it: Strapi removes the link from their published version. Editing and publishing a published Artikel needs nothing else.

### Seed: contents created on start

On every start, Strapi creates the contents from `seed/` that it does not have yet (`src/seed.ts`). Existing entries stay untouched: the seed never overwrites what editors changed, and changing a file does not change an existing entry. An entry deleted in Strapi comes back with the next start. Errors are only logged (`Seed: …`), so Strapi starts anyway. The Docker image contains `seed/`, so this runs in every environment.

- **`checklisten-detailseiten/<schluessel>.md`:** `# <name>`, then the sections `## Einleitung`, `## Wann`, `## Wo` and `## Unterlagen`. Created published, or as a draft if there is no text yet. A new step needs such a file (a test checks this).
- **`artikel/<slug>.md`:** `# <titel>`, the line `Quelle: <url>`, then the text. Copied unchanged from `resources/familienportal/`, except that links to other Artikel in the seed point to our pages.
- **`familienleistungen/<slug>.md`:** `# <name>`, then per group `## <titel>` and a list of links to files in `artikel/`. Only created if all its Artikel exist.

To seed another content type, add a folder to `seed/` and a `createMissing` call to `seed()`.

### Generated types: `types/generated/`

`strapi develop` generates TypeScript types for all content types and components into `types/generated/` (on start and whenever a schema changes). Code that reads or writes content with the Document Service (`strapi.documents(...)`) is type-checked against them.

The types are committed, because `strapi build` and `tsc` (CI, Docker image) only compile and do not generate them: generating needs a fully registered Strapi instance, including the secrets.

- After changing a schema (by hand or in the Content-Type Builder), start `pnpm start:cms` once and commit the updated `types/generated/` together with the schema.
- After a Strapi update, regenerate them the same way.
- They are excluded from oxfmt and oxlint, so Strapi can overwrite them as-is.

## Updating Strapi

Follow the official Strapi docs: [Upgrades](https://docs.strapi.io/cms/upgrades) and the [upgrade tool](https://docs.strapi.io/cms/upgrade-tool). Specific to this project:

- All `@strapi/*` packages must always have the same version. Dependabot groups them into one pull request for minor and patch updates and leaves out major updates.
- The upgrade tool is wrapped in package scripts: `strapi:upgrade` for minor and patch updates, `strapi:upgrade:major` for major updates, each with a `:dry` variant:

  ```sh
  pnpm --filter @familienservice/cms strapi:upgrade:dry   # preview the latest minor/patch update
  pnpm --filter @familienservice/cms strapi:upgrade       # apply it
  ```
