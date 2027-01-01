#!/usr/bin/env bash
set -euo pipefail

app=${1:?Pass the hardened macOS app}
case ${2:-} in
  ""|--release) ;;
  *) echo "Unknown check mode" >&2; exit 2 ;;
esac
inventory=apps/desktop/dist/inventory
mkdir -p "$inventory"
codesign --verify --deep --strict "$app"
plutil -extract ElectronAsarIntegrity json -o "$inventory/asar.json" "$app/Contents/Info.plist"
node - "$app" <<'JS'
const { getCurrentFuseWire, FuseV1Options } = require("./apps/desktop/node_modules/@electron/fuses");
const assert = require("node:assert/strict");
const integrity = require("./apps/desktop/dist/inventory/asar.json")["Resources/app.asar"];
assert.equal(integrity.algorithm, "SHA256");
const { getRawHeader, listPackage } = require("./apps/desktop/node_modules/@electron/asar");
const { createHash } = require("node:crypto");
const archive = process.argv[2] + "/Contents/Resources/app.asar";
assert.equal(createHash("sha256").update(getRawHeader(archive).headerString).digest("hex"), integrity.hash);
const entries = listPackage(archive);
const expected = new Set([
  "/package.json", "/out", "/out/main", "/out/main/chunks", "/out/main/index.mjs",
  "/out/main/worker.mjs", "/out/preload", "/out/preload/index.cjs",
  "/out/renderer", "/out/renderer/assets", "/out/renderer/index.html",
  "/out/renderer/licenses", "/out/renderer/licenses/mitr-OFL.txt",
  "/out/renderer/licenses/atkinsonhyperlegiblemono-OFL.txt",
  "/out/renderer/licenses/opensans-OFL.txt",
]);
for (const entry of entries) {
  if (expected.delete(entry)) continue;
  if (/^\/out\/main\/chunks\/[\w-]+\.js$/.test(entry)) continue;
  assert.match(entry, /^\/out\/renderer\/assets\/[\w-]+\.(?:js|css|png|ttf|webp)$/);
}
assert.deepEqual([...expected], [], "Missing application entries");
require("node:fs").writeFileSync("apps/desktop/dist/inventory/contents.txt", entries.join("\n") + "\n");
getCurrentFuseWire(process.argv[2]).then(wire => {
  for (const [name, expected] of Object.entries({
    RunAsNode: "0",
    EnableNodeOptionsEnvironmentVariable: "0",
    EnableNodeCliInspectArguments: "0",
    GrantFileProtocolExtraPrivileges: "0",
    EnableCookieEncryption: "1",
    EnableEmbeddedAsarIntegrityValidation: "1",
    OnlyLoadAppFromAsar: "1",
  })) {
    assert.equal(String.fromCharCode(wire[FuseV1Options[name]]), expected, name);
    console.log(name, expected);
  }
});
JS
native="$app/Contents/Resources/native/gameartcraft-native.darwin-arm64.node"
lipo "$native" -verify_arch arm64
shasum -a 256 "$app/Contents/Resources/app.asar" "$native" > "$inventory/sha256.txt"
cargo tree --locked --edges normal -p gameartcraft-native --prefix none | sort -u > "$inventory/rust.txt"
for part in main preload renderer; do
  test -s "$inventory/$part.txt"
done
if [[ ${2:-} == --release ]]; then
  signature=$(codesign -dv --verbose=4 "$app" 2>&1)
  if ! grep -q '^Authority=Developer ID Application:' <<< "$signature"; then
    echo "Developer ID Application signature missing" >&2
    exit 1
  fi
  grep -q 'flags=.*runtime' <<< "$signature"
  spctl --assess --type execute -vv "$app"
  xcrun stapler validate "$app"
fi
