#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
pkg install -y proot-distro util-linux termux-api
if ! proot-distro login debian -- true 2>/dev/null; then proot-distro install debian; fi
proot-distro login debian -- bash -lc 'apt-get update && apt-get install -y ca-certificates curl chromium git build-essential python3'
# Node 24 official Linux ARM64/x64 distribution; verify published checksum.
proot-distro login debian -- bash -lc '
set -eu
case "$(uname -m)" in aarch64) arch=arm64;; x86_64) arch=x64;; *) echo Unsupported architecture; exit 1;; esac
cd /tmp
base=https://nodejs.org/dist/latest-v24.x
curl -fsS "$base/SHASUMS256.txt" -o SHASUMS256.txt
file=$(awk -v a="$arch" '"'"'$2 ~ ("-linux-" a "\\.tar\\.xz$") {print $2; exit}'"'"' SHASUMS256.txt)
test -n "$file"
curl -fsS "$base/$file" -o "$file"
grep "  $file$" SHASUMS256.txt | sha256sum -c -
tar -xJf "$file" -C /usr/local --strip-components=1
node --version
'
umask 077
proot-distro login debian --bind "$PWD:/opt/nx-agent" -- bash -lc 'cd /opt/nx-agent && bash android/setup-linux.sh'
mkdir -p "$HOME/.termux/boot"
printf '#!/data/data/com.termux/files/usr/bin/bash\nexec bash %q boot\n' "$PWD/android/hub.sh" > "$HOME/.termux/boot/nx-agent-hub"
chmod 700 "$HOME/.termux/boot/nx-agent-hub"
echo "Installed. Run bash android/hub.sh start"
