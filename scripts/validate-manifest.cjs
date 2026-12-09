// Offline manifest validation with Atlassian's own @forge/manifest validator.
// It ships inside the Forge CLI; pass its path if it is not resolvable:
//   node scripts/validate-manifest.cjs <path-to-@forge/manifest>
// or set FORGE_MANIFEST_PKG to that path.
const path = require('path');
const candidates = [process.argv[2], process.env.FORGE_MANIFEST_PKG, '@forge/manifest'].filter(Boolean);
let m;
for (const c of candidates) {
  try {
    m = require(c);
    break;
  } catch {
    /* try next */
  }
}
if (!m) {
  console.log('Skipping offline manifest validation (@forge/manifest not found). Run `forge lint` instead.');
  process.exit(0);
}
m.validate(false, path.resolve(__dirname, '..', 'manifest.yml'))
  .then((r) => {
    if (r.success) {
      console.log('manifest OK');
    } else {
      console.log(JSON.stringify(r.errors, null, 1));
      process.exit(1);
    }
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
