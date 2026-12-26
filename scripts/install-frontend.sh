#!/bin/sh
# Install a verified frontend without touching the signed desktop app or server data.
set -eu
repo=hheei/t3code
version=${T3CODE_VERSION:-${1:-}}
if [ -z "$version" ]; then
  version=$(curl -fsSL --retry 3 -H 'Accept: application/json' "https://github.com/$repo/releases/latest" | sed -n 's/.*"tag_name": *"v\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*-r[1-9][0-9]*\)".*/\1/p' | head -n 1)
fi
printf '%s\n' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+-r[1-9][0-9]*$' || { echo 'Invalid or missing fork version' >&2; exit 1; }
base=${T3CODE_RELEASE_BASE_URL:-https://github.com/$repo/releases/download}
root=${T3CODE_HOME:-$HOME/.t3}/custom-frontend
mkdir -p "$root"
work=$(mktemp -d "$root/.stage-XXXXXX")
trap 'rm -rf "$work"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
curl -fsSL --retry 3 "$base/v$version/SHA256SUMS" -o "$work/SHA256SUMS"
curl -fsSL --retry 3 "$base/v$version/frontend.tar.gz" -o "$work/frontend.tar.gz"
expected=$(awk '$2 == "frontend.tar.gz" || $2 == "*frontend.tar.gz" {print $1; exit}' "$work/SHA256SUMS")
if command -v sha256sum >/dev/null 2>&1; then actual=$(sha256sum < "$work/frontend.tar.gz" | cut -d' ' -f1); else actual=$(shasum -a 256 < "$work/frontend.tar.gz" | cut -d' ' -f1); fi
[ -n "$expected" ] && [ "$actual" = "$expected" ] || { echo 'Frontend checksum mismatch' >&2; exit 1; }
mkdir "$work/dist"
tar -xzf "$work/frontend.tar.gz" -C "$work/dist"
[ -f "$work/dist/index.html" ] || { echo 'Frontend archive is missing index.html' >&2; exit 1; }
# Keep the selected directory itself in place so the desktop watcher stays attached.
# Copy hashed assets first; publish index.html last so it never points at missing assets.
mkdir -p "$root/current"
mv "$work/dist/index.html" "$work/index.html"
cp -R "$work/dist/." "$root/current/"
mv -f "$work/index.html" "$root/current/index.html"
printf '%s\n' "$version" > "$root/current/.fork-version"
printf 'Frontend %s installed. In the official Desktop choose View > Use Custom Frontend and select:\n%s\n' "$version" "$root/current"
