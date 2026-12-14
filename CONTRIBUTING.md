# Contributing to htmgo

Thanks for helping. This file covers how the repository is laid out and
how to build and test it. Please also read the
[Code of Conduct](CODE_OF_CONDUCT.md); security issues go through
[SECURITY.md](SECURITY.md), not public issues.

## Prerequisites

- Go 1.27.5 or newer
- Node.js and npm for JS tests and site builds. CI uses Node 22.x. On that line, the locked dependencies require 22.22.2 or newer.
- Optional: [Task](https://taskfile.dev) for the examples' `Taskfile.yml`
- Optional: Docker or Podman to build the release images

## Repository layout

This is a multi-module monorepo.

| Directory                | Module                                             |
| ------------------------ | -------------------------------------------------- |
| `framework/`             | `github.com/franchb/htmgo/framework/v2`            |
| `framework-ui/`          | `github.com/franchb/htmgo/framework-ui/v2`         |
| `extensions/websocket/`  | `github.com/franchb/htmgo/extensions/websocket/v2` |
| `tools/html-to-htmgo/`   | `github.com/franchb/htmgo/tools/html-to-htmgo/v2`  |
| `cli/htmgo/`             | `github.com/franchb/htmgo/cli/htmgo/v2` (the CLI)  |
| `htmgo-site/`            | documentation site (app)                           |
| `templates/starter/`     | template copied by `htmgo template` (app)          |
| `examples/*`             | example apps                                       |

### go.work and GOWORK=off

The root `go.work` lists the library modules (and the astgen test
sample), so a change in `framework/` is picked up by `framework-ui/`,
`cli/htmgo/` and the others without publishing a version.

The apps (`htmgo-site`, `templates/starter`, `examples/*`) are **not** in
`go.work`. They reach the local framework through `replace` directives in
their own `go.mod`. Run Go commands in them with `GOWORK=off`, or Go
fails with "current directory is contained in a module that is not one
of the workspace modules listed in go.work":

```bash
cd htmgo-site
GOWORK=off go mod tidy
GOWORK=off htmgo build
```

CI also runs every library module with `GOWORK=off`, so each `go.mod`
must be complete on its own. After changing dependencies, run
`GOWORK=off go mod tidy` in that module.

## Building and running

Install the CLI from your checkout:

```bash
cd cli/htmgo && go install .
```

Inside an app:

```bash
htmgo generate   # regenerate __htmgo/ (routes, assets) from the source tree
htmgo watch      # dev server with live reload
htmgo build      # production binary in ./dist
```

`__htmgo/` is generated and gitignored. Never edit it by hand, and do not
commit it.

For htmgo-site, run `npm ci` first (Tailwind plugins).

## Tests

What CI runs (`.github/workflows/tests.yml`), per library module:

```bash
for m in framework framework-ui cli/htmgo extensions/websocket tools/html-to-htmgo tools/release; do
  (cd "$m" && GOWORK=off go vet ./... && GOWORK=off go test -race ./...) || exit 1
done
```

Run `python3 tools/check-doc-examples.py` from the repository root to compile the README, agent skill, and selected documentation-site examples against the local framework.

A single test:

```bash
cd framework && go test ./h/ -run TestSimpleRender
```

JS extensions (htmx 4, vitest):

```bash
cd framework/assets/js
npm ci
npm run typecheck
npm run build
npm test
```

Keep exact versions of `htmx.org` and `alpinejs` in the [JS manifest](framework/assets/js/package.json).
Check the [htmx releases](https://github.com/bigskysoftware/htmx/releases) before upgrading.
The npm `latest` tag can point to an older major than the framework uses.
The build bundles htmx and copies the result to the minimal example. Commit
both copies of `htmgo.js` when the build changes them.

For Dependabot PRs under `framework/assets/js`, the [Tests workflow](.github/workflows/tests.yml)
commits both bundles to the PR branch if the build changes them and the JS
tests pass. The commit uses `[dependabot skip]` so Dependabot can still rebase.
The workflow uses a [GitHub App](#github-app-for-bundle-commits) to create
the commit so [GitHub starts PR checks automatically](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow).
Only Dependabot can trigger the writer, so the App's commit cannot start a loop.

Alpine.js is a development dependency for compatibility tests. Apps load it
separately. When upgrading it, update the CDN URLs in the
[Alpine example](htmgo-site/pages/docs/htmx-extensions/alpine-compat.go) and
[agent guidance](.claude/skills/htmgo-guidance/SKILL.md). The tests check
those URLs and run the shipped scripts together.

Also run before opening a PR:

```bash
go install golang.org/x/vuln/cmd/govulncheck@latest
(cd <module> && GOWORK=off govulncheck ./...)
```

Tests use `stretchr/testify` (`assert`, `require`) and `t.Parallel()`
where possible. Add a regression test with every bug fix.

### GitHub App for bundle commits

A maintainer sets this up once per repository. Contributors can build and
test the client without App credentials.

1. [Register a GitHub App](https://github.com/settings/apps/new) on the repository owner's account.
   Use the repository URL as the homepage. Leave callback and setup URLs blank,
   disable **Webhook → Active**, and select **Only on this account**.
   Grant **Repository permissions → Contents → Read and write**. Leave other
   permissions at their defaults and subscribe to no events.
2. Choose **Install App**, then **Install** next to the repository owner.
   Choose **Only select repositories**, select just this repository and click **Install**.
3. Copy the App's **Client ID** into the repository variable `BUNDLE_APP_CLIENT_ID`
   under **Settings → Secrets and variables → Actions → Variables**.
4. In the App settings, open **Credentials → Key pairs → New key**.
   Save the complete downloaded PEM, including the first and last lines,
   as `BUNDLE_APP_PRIVATE_KEY` under **Settings → Secrets and variables → Dependabot**.
   [Dependabot-triggered workflows use their own secret store](https://docs.github.com/en/code-security/reference/supply-chain-security/troubleshoot-dependabot/dependabot-on-actions).
   Keep the key out of Git, logs and PRs.

On each Dependabot update to `framework/assets/js`, **Check bundle App authentication**
mints a read-only token and verifies that it can access only this repository.
The check runs independently of the JS build. If it fails, check the Client ID,
the Dependabot secret and the App installation.

GitHub skips **Commit rebuilt Dependabot bundles** when the bundles are unchanged.
When they change, the writer requests a separate write token only after the
authentication check and JS tests pass. The App commits both copies of
`htmgo.js`, then **Tests** runs on the new commit with both App jobs skipped.

## Commits and pull requests

- Keep each commit to one logical change, and each PR to one topic.
- Commit subjects use a Conventional-Commits-style prefix, with an
  optional scope:
  - `feat(framework): …` new functionality
  - `fix(cli): …` bug fix
  - `test(html-to-htmgo): …` tests only
  - `docs: …`, `docs(changelog): …` documentation
  - `ci: …`, `ci(release): …` workflows, Docker
  - `chore: …` maintenance, tidying
  - `security: …` vulnerability fixes
  - `deps(<module>): …` dependency bumps (Dependabot uses this)
- Explain *why* in the body, not only what.
- Add an entry under `## [Unreleased]` in `CHANGELOG.md` for any
  user-visible change, and call out breaking changes.
- Never push directly to `master`; open a PR and wait for green CI.

## Releases

Releases are automatic. Every merge to `master` that changes a module in a
way that matters to its users is tagged and released by the
[Release workflow](.github/workflows/release.yml) once the Tests (and, for
framework changes, the dependency updater) have succeeded on it.

Each module is tagged separately, with its directory as the prefix
(`framework/v2.1.0`, `cli/htmgo/v2.1.1`; see
[the Go modules reference](https://go.dev/ref/mod#vcs-version)), and every
release also gets a repository-wide tag (`v2.2.0`). That release is marked
latest and carries the `htmgo` binaries, `SHA256SUMS` and build provenance.
Asset names have no version in them, so
`https://github.com/franchb/htmgo/releases/latest/download/htmgo_linux_amd64.tar.gz`
always points to the newest build.

How versions are chosen (`tools/release`):

- A module takes part if it has at least one `<dir>/vX.Y.Z` tag. The
  examples, the site and the templates have none and are never released.
  To release a new module, tag its first version by hand.
- Its next version comes from the commits since its latest tag on
  `master` that touch its directory (nested modules excluded). The commit
  subject (the squash-merge title, i.e. the PR title) decides the bump:
  - `type!:` or a `BREAKING CHANGE:` footer: major
  - `feat`: minor
  - `fix`, `perf`, `security`, `revert`, `deps`, `build(deps)`,
    `chore(deps-dev)`, and the updater's "Auto-update HTMGO framework
    version" commits: patch
  - anything else (`chore`, `ci`, `docs`, `test`, `refactor`, …): no release
- The repository tag gets the largest bump of the modules released, but at
  most a minor one.
- A breaking change cannot be released as v2.x, and a /v2 module path cannot
  carry v3 tags ([major version suffixes](https://go.dev/ref/mod#major-version-suffixes)).
  So a breaking commit stops the release workflow with an error until either
  the module path moves to `/v3` (the next release is then `v3.0.0`) or a
  maintainer decides the change is compatible and pushes the next tag by hand
  (later releases continue from it).
- A module whose `go.mod` has `replace` directives is not released.

Try a plan locally (it only reads the repository):

```bash
cd tools/release && GOWORK=off go run . -repo ../.. -head origin/master \
  -out /tmp/release -repo-url https://github.com/franchb/htmgo -binary cli/htmgo=htmgo
```

or run the Release workflow by hand with "dry run" checked: it plans and
builds, and creates no tags or releases.

After a framework change lands on master, the
"Update HTMGO Framework Dependency" workflow bumps the other modules'
framework requirement first, so the tags land on that commit.
