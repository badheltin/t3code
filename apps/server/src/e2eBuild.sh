#!/bin/bash
# build.sh: two release archives from main and from main + patch
set -euo pipefail; cd "$1"; export CI=1 T3CODE_TELEMETRY_CHANNEL=dev; s=$(date +%s); say(){ echo "$(( $(date +%s)-s ))s $*"; }

mkdir -p /tmp/rm/x $HOME/rel; N=0.1.18-nightly.20261223.6701; curl -fsSL https://github.com/pingdotgg/t3code/releases/download/v$N/t3-$N-darwin-arm64.tar.gz | tar xz -C /tmp/rm/x --strip-components=1; mkdir -p /tmp/rm/darwin-arm64; cp /tmp/rm/x/resource-monitor/darwin-arm64/* /tmp/rm/darwin-arm64/ 2>/dev/null || cp -r /tmp/rm/x/resource-monitor/. /tmp/rm/; say monitor
one(){ v=$1; node scripts/update-release-package-versions.ts $v; [ -f apps/server/dist/client/index.html ] || vp run --filter t3 build; say "$v web"; node apps/server/scripts/cli.ts build-exe; say "$v exe"
 node scripts/build-cli-archive.ts --platform mac --arch arm64 --version $v --resource-monitor-dir /tmp/rm --output-dir $HOME/rel/v$v; (cd $HOME/rel/v$v; for f in *.tar.gz; do [ "$f" = t3-$v-darwin-arm64.tar.gz ] || mv "$f" t3-$v-darwin-arm64.tar.gz; done; shasum -a 256 *.tar.gz > SHA256SUMS; ls -l); say "$v archive"; }
one 0.1.18-nightly.20261224.9001
one 0.1.18-nightly.20261224.9002
say done
