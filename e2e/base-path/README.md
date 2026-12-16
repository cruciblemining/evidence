# Base-path end-to-end checks

Playwright checks for serving Evidence under a URL prefix (`EVIDENCE_BASE_PATH`). One scenario suite runs against five targets, each behind nginx with Postgres:

| Project          | App under test                          | Base        |
| ---------------- | --------------------------------------- | ----------- |
| `binary-root`    | CLI binary built without a base         | `/`         |
| `binary-reports` | CLI binary built with `/reports`        | `/reports`  |
| `image-root`     | `cli/Dockerfile.source` image, unset    | `/`         |
| `image-reports`  | same image, `EVIDENCE_BASE_PATH=/reports` | `/reports` |
| `image-apps-bi`  | same image, `EVIDENCE_BASE_PATH=/apps/bi/` | `/apps/bi` |

Every page test also checks that each same-origin request stays under the base and succeeds, and on image targets that no response leaks the build sentinel.

## Running

Needs Docker and Playwright's Chromium (`pnpm --filter @evidence/e2e-base-path exec playwright install chromium` once).

```bash
pnpm e2e:base-path                            # all targets
pnpm e2e:base-path --project image-reports    # one target
pnpm e2e:base-path --list                     # list tests, build nothing
E2E_REBUILD=1 pnpm e2e:base-path              # rebuild binaries and image first
```

The first run builds what's missing: the two CLI binaries (into `.bin/`) and the `evidence-serve:e2e` image. Later runs reuse them, so set `E2E_REBUILD=1` after changing the CLI or core. `E2E_IMAGE=<tag>` runs the image targets against an existing image.

Each target runs as its own compose project (`evd-bp-<target>`) on fixed ports (18101-18105, dev 18111-18115). Stacks come down with `docker compose down -v` when the target finishes, and a global teardown removes any left behind.

On failure, the HTML report in `playwright-report/` has the trace, a screenshot and the container logs for each failing test.

## When to run it

Run the full suite locally:

- before merging changes that touch routing, links, the Bun server, the adapter or the image;
- after every upstream rebase, since upstream code builds root-absolute URLs and a rebase can bring new ones back.

GitHub CI (`.github/workflows/base-path-image.yml`) runs only the tests tagged `@ci`, against `image-root` and `image-reports`, before publishing the image.

## Tags

- `@ci`: the subset CI runs.
- `@binary`: CLI binary targets only (startup URL, `evidence dev`, docs and validate parity).
- `@image`: image targets only (restart with a new base, invalid value, read-only root filesystem).
