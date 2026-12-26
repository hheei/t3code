# Personal agent workspace fork

An **unofficial personal fork** based on [T3 Code](https://github.com/pingdotgg/t3code). It is not maintained or endorsed by T3 Tools, Inc.

The goal is to maintain a custom server and web frontend while continuing to use the official desktop and mobile apps. This avoids maintaining a separate Electron app, app signing, mobile builds, and relay infrastructure.

## Components

| Component                               | Distribution               |
| --------------------------------------- | -------------------------- |
| Server (CLI and background service)     | This fork                  |
| Custom frontend                         | This fork                  |
| Desktop and mobile apps                 | Official upstream releases |
| Communication, authentication and relay | Upstream implementation    |

The fork includes native agent MCP policy: role-aware discovery and call restrictions, reduced orchestration guidance, and T3 delegation with child-thread reuse. Browser and device access default off; existing explicit settings are respected. No external Python proxy is needed for these policies. Native reuse hints and a request-side guard against cancelling a superseded active local delegation replace the proxy registry. Agent HTTP MCP responses compact known redundant metadata without changing the service results, peer responses or conversation history. Native context prompts include recovery guidance and concise local sender notes. OpenAI dictation accepts an optional custom endpoint supporting both `/v1/audio/transcriptions` and `/v1/chat/completions` (Qwen3-ASR), with an optional API key and Chinese disfluency cleanup. agy-fast remains separate.

## Install

Supported server archives: macOS Apple Silicon and Linux x86-64. Install an authenticated coding agent separately as described in the [upstream provider guide](docs/user/install.md).

Once a release has been published on the [releases page](https://github.com/hheei/t3code/releases), review and run the installer from this fork:

```sh
curl -fsSL https://raw.githubusercontent.com/hheei/t3code/fork/distribution/scripts/install.sh | sh
```

For a new installation, run `~/.local/bin/t3 service install` to start the background service. For migration from an existing server, see [migration instructions](FORK.md). Keep the same T3 home to retain the environment identity, projects and history. Do not run two servers against the same home.

Use the [official desktop app](https://t3.codes/download), turn off **Settings → Environments → Local environment**, and pair with the independently running local server using `t3 pair`. The official mobile apps connect using the upstream remote-access mechanisms.

### Custom frontend (optional)

```sh
curl -fsSL https://raw.githubusercontent.com/hheei/t3code/fork/distribution/scripts/install-frontend.sh | sh
```

In the official desktop app, choose **View → Use Custom Frontend…** and select `~/.t3/custom-frontend/current`. No desktop rebuild is required. Use **Restore Bundled Frontend** to revert.

## Updates and releases

Use the fork CLI's `t3 update` for server updates and rerun the frontend installer to update the frontend. The official desktop and mobile apps keep their own update channels. Keep the fork's upstream base compatible with the installed clients.

Versions use `X.Y.Z-rN`, for example `0.1.17-r1`. Change `.fork-version` and push to `fork/distribution` to build both server archives and the frontend, generate SHA256 checksums, and create a draft release. See [FORK.md](FORK.md) for deployment and release details.

## Upstream and license

The upstream source is MIT-licensed; see [LICENSE](LICENSE) and [TRADEMARK.md](TRADEMARK.md). Upstream trademarks and branding remain the property of their respective owners. The fork is for personal development; public derivative binaries require branding review before publication.

- [Upstream documentation](docs/README.md)
- [Remote access](docs/user/remote-access.md)
- [Custom frontends](docs/user/custom-frontends.md)
