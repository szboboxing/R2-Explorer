// Patch compiled R2-Explorer bundle so files can be previewed in the browser.
//
// Two fixes:
//   1. Backend (worker): Content-Disposition "attachment" -> "inline", so the
//      browser renders images / PDFs / videos / audio instead of forcing a
//      download. Non-previewable types still download automatically.
//   2. Frontend (dashboard): the file-preview modal creates a Blob without a
//      MIME type, so <img>/<video>/<audio>/pdf cannot render the blob: URL.
//      Pass the response's content-type as the Blob type.
//
// This runs AFTER `npm install r2-explorer` and patches node_modules in place,
// just like patch-locale.js. Safe to skip if the target strings are absent
// (e.g. a newer r2-explorer release changed the bundle) — it just warns.

const fs = require('fs');
const path = require('path');

const pkgRoot = path.join(__dirname, 'node_modules', 'r2-explorer');
if (!fs.existsSync(pkgRoot)) {
	console.log('[patch-preview] r2-explorer not found in node_modules, skipping.');
	process.exit(0);
}

let changed = 0;
let warned = 0;

function patchFile(filePath, transform, label) {
	let content;
	try {
		content = fs.readFileSync(filePath, 'utf8');
	} catch {
		return;
	}
	const original = content;
	content = transform(content);
	if (content !== original) {
		fs.writeFileSync(filePath, content, 'utf8');
		console.log(`[patch-preview] ${label}: ${path.relative(pkgRoot, filePath)}`);
		changed++;
		return true;
	}
	return false;
}

// ---------------------------------------------------------------------------
// 1. Backend: attachment -> inline
// ---------------------------------------------------------------------------
const distDir = path.join(pkgRoot, 'dist');
if (fs.existsSync(distDir)) {
	for (const file of fs.readdirSync(distDir)) {
		if (!file.endsWith('.js') && !file.endsWith('.mjs')) continue;
		const fp = path.join(distDir, file);
		patchFile(
			fp,
			(c) => c.split('attachment; filename=').join('inline; filename='),
			'backend (inline disposition)',
		);
	}
} else {
	console.warn('[patch-preview] WARN: dist/ not found, backend not patched.');
	warned++;
}

// ---------------------------------------------------------------------------
// 2. Frontend: give the preview Blob a MIME type
// ---------------------------------------------------------------------------
// Compiled v1.2.0 pattern (FilePreview.vue openFile):
//   if(d.downloadType==="objectUrl"){const b=new Blob([g.data]);f=URL.createObjectURL(b)}...
// where `g` is the axios response. We inject the content-type from its headers.
const FRONTEND_NEEDLE = 'const b=new Blob([g.data])';
const FRONTEND_REPLACEMENT =
	'const b=new Blob([g.data],g.headers&&g.headers["content-type"]?{type:g.headers["content-type"]}:{})';

function walk(dir, cb) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fp = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			walk(fp, cb);
		} else if (entry.name.endsWith('.js')) {
			cb(fp);
		}
	}
}

const dashboardDir = path.join(pkgRoot, 'dashboard');
if (fs.existsSync(dashboardDir)) {
	let frontendPatched = 0;
	walk(dashboardDir, (fp) => {
		const ok = patchFile(
			fp,
			(c) => {
				if (c.includes(FRONTEND_NEEDLE)) {
					return c.split(FRONTEND_NEEDLE).join(FRONTEND_REPLACEMENT);
				}
				return c;
			},
			'frontend (blob mime type)',
		);
		if (ok) frontendPatched++;
	});
	if (frontendPatched === 0) {
		console.warn(
			'[patch-preview] WARN: no frontend bundle matched the Blob pattern. ' +
				'If r2-explorer was upgraded, patch-preview.js may need updating.',
		);
		warned++;
	}
} else {
	console.warn('[patch-preview] WARN: dashboard/ not found, frontend not patched.');
	warned++;
}

console.log(`[patch-preview] Done. Files changed: ${changed}, warnings: ${warned}.`);
