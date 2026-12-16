<!-- Fork-only (cruciblemining/evidence): kept out of docs/ so upstream's pages stay untouched. -->

# Serving under a sub-path

By default the app is served at the root of its host (`https://example.com/`). To serve it under a prefix instead (`https://example.com/reports/`), set `EVIDENCE_BASE_PATH`. Every page, query, asset and font is then served under that prefix.

`EVIDENCE_BASE_PATH` must be an absolute path of plain segments, such as `/reports` or `/apps/bi`. One trailing slash is dropped. Anything else (`reports`, `/`, a full URL, `..`, `%`, spaces, empty segments) is rejected with an error naming the variable.

## With the container image

The `ghcr.io/cruciblemining/evidence-serve` image reads `EVIDENCE_BASE_PATH` when the container starts, so changing it needs a restart, not a rebuild. Left unset, the app is served at `/`.

`compose.yml`:

```yaml
services:
  evidence:
    image: ghcr.io/cruciblemining/evidence-serve:latest
    environment:
      EVIDENCE_BASE_PATH: /reports
      EVIDENCE_BASIC_USER: reports
      EVIDENCE_BASIC_PASSWORD: ${EVIDENCE_BASIC_PASSWORD:?}
    volumes:
      - ./my-project:/project:ro
    # The image only writes to /tmp, so the root filesystem can be read-only.
    read_only: true
    tmpfs:
      - /tmp

  proxy:
    image: nginx:alpine
    ports:
      - '8080:8080'
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro
```

`nginx.conf`:

```nginx
server {
    listen 8080;

    # Forward the prefix unchanged: no URI after the upstream address.
    location /reports/ {
        proxy_pass http://evidence:3000;
        proxy_set_header Host $host;
    }
    location = /reports {
        proxy_pass http://evidence:3000;
        proxy_set_header Host $host;
    }
}
```

Open `http://localhost:8080/reports/`.

### Outbound requests

Apart from your warehouse queries, `serve` makes three kinds of outbound request:

- a check for a newer CLI version, at start
- anonymous usage telemetry
- a cloud platform probe by the bundled Snowflake driver, at start and whichever connector you use (`169.254.169.254` and `metadata.google.internal`)

To turn all three off, for example on a network where nothing should call out, set:

```yaml
environment:
  EVIDENCE_UPDATE_CHECK_DISABLED: '1'
  EVIDENCE_TELEMETRY_DISABLED: '1'
  SNOWFLAKE_DISABLE_PLATFORM_DETECTION: 'true'
```

Each switch covers only its own request. For the two `EVIDENCE_` switches, empty, `false` and `0` count as unset. The Snowflake one only accepts `true`.

## With the CLI binary

The CLI binary's base path is fixed when it is built:

```bash
EVIDENCE_BASE_PATH=/reports pnpm cli:build
```

The binary at `cli/dist/evidence` then serves under `/reports/`, and `evidence serve` prints the URL with the prefix.

## Proxy requirements

- **Forward the prefix unchanged.** The app expects `/reports/...` and does not work behind a proxy that strips it. In nginx, write `proxy_pass` without a URI (`proxy_pass http://evidence:3000;`, not `.../;`).
- **Send a loopback `Host` header when `serve` is bound to localhost.** With the default `--host 127.0.0.1`, `serve` rejects requests whose `Host` isn't `localhost` or `127.0.0.1`, so a proxy on the same machine needs `proxy_set_header Host localhost;`. With `--host 0.0.0.0` (as in the image) any `Host` is accepted.

If the proxy also forwards paths outside the prefix, the app answers `GET /` with a redirect to `/reports/` and every other path with 404.

## Writing links and asset paths

Keep writing links and asset paths relative to the project root. Under a prefix, a URL that starts with a single `/` gets the prefix added: `[Detail](/detail)` links to `/reports/detail`, and `![Logo](/logo.png)` loads `static/logo.png` from `/reports/logo.png`. This covers markdown links and images, `<a href>` and `evidence.navigate()` in `html` blocks, table link columns, `link_button`, the `image`, `audio`, `file` and `iframe` tags, and `area_layer`'s `geojson_url`.

Relative links (`detail`), `#` and `?` links, `//host` and full URLs are left as written. A link that already includes the prefix gets it again (`/reports/q3` becomes `/reports/reports/q3`), so don't include it.

`evidence login` and Studio sign-in aren't supported on a build with a base path. Use a `connection.yaml` direct connector.

The image is built from `cli/Dockerfile.source` and published by `.github/workflows/base-path-image.yml`. End-to-end checks: `e2e/base-path/README.md`.
