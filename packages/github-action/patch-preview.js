// Patch the compiled r2-explorer *worker* bundle.
//
// The dashboard is now built from this repo's source (see deploy.yml), so the
// frontend fixes live in the Vue source and no longer need string patching
// here. The worker, however, still comes from the npm package, and it forces
// `Content-Disposition: attachment`, which makes the browser download every
// file instead of previewing images / PDFs / videos inline.
//
// This script rewrites that header to `inline` in dist/index.js + index.mjs.

const fs = require('fs');
const path = require('path');

const pkgRoot = path.join(__dirname, 'node_modules', 'r2-explorer');
const distDir = path.join(pkgRoot, 'dist');

if (!fs.existsSync(distDir)) {
	console.log('[patch-worker] r2-explorer dist not found, skipping.');
	process.exit(0);
}

let changed = 0;
for (const file of fs.readdirSync(distDir)) {
	if (!file.endsWith('.js') && !file.endsWith('.mjs')) continue;

	const filePath = path.join(distDir, file);
	const content = fs.readFileSync(filePath, 'utf8');
	const patched = content.split('attachment; filename=').join('inline; filename=');

	if (patched !== content) {
		fs.writeFileSync(filePath, patched, 'utf8');
		console.log('[patch-worker] inline disposition:', file);
		changed++;
	}
}

console.log(`[patch-worker] Done. Files changed: ${changed}.`);
