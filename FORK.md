# Personal fork distribution

Unofficial personal fork based on the upstream MIT-licensed source. The official desktop and mobile apps remain unchanged. No official app, npm package, or relay is published by this repository.

## Release

`fork/distribution` tracks upstream stable tags. Change `.fork-version` to the next `X.Y.Z-rN` revision and push to that branch to build Linux x64 and macOS arm64 CLI archives and a custom frontend. CI smoke-tests the archives and stages a draft release. Review the draft before publishing; do not reuse published revision numbers. The current public branding is inherited from upstream, and must be replaced before distributing a public derivative build.

## Install after release publication

Review the scripts before running them. Download and run `scripts/install.sh` and `scripts/install-frontend.sh` from the matching fork release tag. Set `T3CODE_VERSION` to the desired revision if not using the latest release. Both installers verify SHA256 and use `hheei/t3code` by default.

For an existing installation, save work, stop the old server, and back up the T3 home before migration. On the official desktop, disable **Settings > Environments > Local environment** before installing the independent local service. Keep the existing T3 home for the same environment identity and data. Run the fork CLI's `t3 service install --allow-downgrade` for the first migration from a plain upstream release of the same version (SemVer treats `-r1` as a prerelease). Use the explicit installed CLI path if another `t3` is earlier on PATH. Pair the desktop to the localhost server with `t3 pair`. Select `~/.t3/custom-frontend/current` in **View > Use Custom Frontend**. For a different T3 home, select its corresponding frontend path.

Use the fork CLI's `t3 update` for subsequent server revisions, and rerun the frontend installer to update the frontend. Fork runtimes intentionally do not offer the official client-driven server updater. The desktop and mobile apps continue to update from official sources; match the upstream base when updating this fork. A same-host service must not run concurrently with the desktop's bundled server against the same T3 home.

The server incorporates the MCP discovery and invocation policy and orchestration guidance from t3proxy. It only restricts agent credentials, not external clients or the desktop/mobile RPC. Hidden tools remain callable by exact name if the harness supports it; disabled tools are rejected, including through tool_call. Browser/device defaults are off, with explicit existing settings respected. Disable the old t3proxy wrappers only after verifying the installed fork; the lifecycle policy uses server-owned task and run records for reuse hints and the original proxy stale-cancel check. The guard is a request-side check for a newer active local delegation; core dispatch, queue cancellation and remote stop behavior remain upstream. Agent HTTP responses for delegation, capabilities, thread list and thread read omit allowlisted redundant metadata in both text and structured content. The advertised output schemas allow those omissions; in-process callers and linked peers retain full results. Remaining harness-specific hooks are not migrated.
