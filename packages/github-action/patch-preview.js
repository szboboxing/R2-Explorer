// Patch compiled R2-Explorer bundle so files upload correctly and can be
// previewed in the browser.
//
// Four fixes:
//   1. Backend (worker): Content-Disposition "attachment" -> "inline", so the
//      browser renders images / PDFs / videos / audio instead of forcing a
//      download. Non-previewable types still download automatically.
//   2. Frontend (dashboard): the file-preview modal creates a Blob without a
//      MIME type, so <img>/<video>/<audio>/pdf cannot render the blob: URL.
//      Pass the response's content-type as the Blob type.
//   3. Frontend (dashboard): uploadObjects sends a raw File but the bundled
//      axios build fails to detect File instances (isFile() returns false), so
//      it JSON-serialises them to "{}" and every upload becomes a 2-byte
//      object. Convert the File to a Blob, which axios passes through.
//   4. Frontend (dashboard): uploadObjects also forced
//      "Content-Type: multipart/form-data" with a raw file body, which made
//      axios wrap the body in multipart and store only the boundary. Remove
//      that header.
//
// Runs AFTER `npm install r2-explorer` and patches node_modules in place, just
// like patch-locale.js. Skips gracefully (with a warning) if a newer
// r2-explorer release changed the bundle shape.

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
		return false;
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

// ---------------------------------------------------------------------------
// 1. Backend: attachment -> inline
// ---------------------------------------------------------------------------
const distDir = path.join(pkgRoot, 'dist');
if (fs.existsSync(distDir)) {
	for (const file of fs.readdirSync(distDir)) {
		if (!file.endsWith('.js') && !file.endsWith('.mjs')) continue;
		patchFile(
			path.join(distDir, file),
			(c) => c.split('attachment; filename=').join('inline; filename='),
			'backend (inline disposition)',
		);
	}
} else {
	console.warn('[patch-preview] WARN: dist/ not found, backend not patched.');
	warned++;
}

// ---------------------------------------------------------------------------
// 2-4. Frontend patches
// ---------------------------------------------------------------------------
// Compiled v1.2.0 shapes (minified names from the current bundle):
//   preview modal:  const b=new Blob([g.data])            (g = axios response)
//   upload call:    api.post(`/buckets/${g}/upload`,u,{params:{key:encode(d),
//                     httpMetadata:encode(JSON.stringify({contentType:u.type}))},
//                     headers:{"Content-Type":"multipart/form-data"},
//                     onUploadProgress:f})
const FRONTEND_PATCHES = [
	{
		label: 'blob mime type',
		needle: 'const b=new Blob([g.data])',
		replacement:
			'const b=new Blob([g.data],g.headers&&g.headers["content-type"]?{type:g.headers["content-type"]}:{})',
	},
	{
		label: 'upload file->blob',
		needle: 'api.post(`/buckets/${g}/upload`,u,',
		replacement:
			'api.post(`/buckets/${g}/upload`,u&&typeof u.slice=="function"?u.slice(0,u.size,u.type||"application/octet-stream"):u,',
	},
	{
		label: 'upload drop multipart header',
		needle: ',headers:{"Content-Type":"multipart/form-data"},onUploadProgress:f',
		replacement: ',onUploadProgress:f',
	},
	{
		label: 'upload content-type fallback',
		needle: 'httpMetadata:encode(JSON.stringify({contentType:u.type}))',
		replacement:
			'httpMetadata:encode(JSON.stringify({contentType:u.type||"application/octet-stream"}))',
		// Appears in both uploadObjects and multipartCreate — both take a File,
		// so the octet-stream fallback is safe in each.
		allowMultiple: true,
	},
];

const dashboardDir = path.join(pkgRoot, 'dashboard');
if (fs.existsSync(dashboardDir)) {
	const applied = Object.fromEntries(FRONTEND_PATCHES.map((p) => [p.label, 0]));

	walk(dashboardDir, (fp) => {
		patchFile(
			fp,
			(c) => {
				let out = c;
				for (const p of FRONTEND_PATCHES) {
					if (!out.includes(p.needle)) continue;
					const occurrences = out.split(p.needle).length - 1;
					if (occurrences !== 1 && !p.allowMultiple) {
						console.warn(
							`[patch-preview] WARN: "${p.label}" needle found ${occurrences}x in ${path.relative(pkgRoot, fp)}; skipping it there.`,
						);
						continue;
					}
					out = out.split(p.needle).join(p.replacement);
					applied[p.label]++;
				}
				return out;
			},
			'frontend bundle',
		);
	});

	for (const p of FRONTEND_PATCHES) {
		if (applied[p.label] === 0) {
			console.warn(
				`[patch-preview] WARN: "${p.label}" patch not applied — r2-explorer bundle may have changed.`,
			);
			warned++;
		}
	}
} else {
	console.warn('[patch-preview] WARN: dashboard/ not found, frontend not patched.');
	warned++;
}

console.log(`[patch-preview] Done. Files changed: ${changed}, warnings: ${warned}.`);
