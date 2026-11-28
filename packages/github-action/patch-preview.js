// Patch compiled R2-Explorer bundle so files upload cleanly and can be
// previewed in the browser.
//
// Three fixes:
//   1. Backend (worker): Content-Disposition "attachment" -> "inline", so the
//      browser renders images / PDFs / videos / audio instead of forcing a
//      download. Non-previewable types still download automatically.
//   2. Frontend (dashboard): the file-preview modal creates a Blob without a
//      MIME type, so <img>/<video>/<audio>/pdf cannot render the blob: URL.
//      Pass the response's content-type as the Blob type.
//   3. Frontend (dashboard): uploadObjects forces "Content-Type:
//      multipart/form-data" but sends a raw File body (not FormData). The
//      worker stores request.raw.body verbatim, so the boundary gets stored
//      instead of the file content (objects end up ~44 bytes of boundary
//      text). Remove the header so axios sends the raw file bytes.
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

function countOccurrences(haystack, needle) {
	return haystack.split(needle).length - 1;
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
// where `g` is the axios response. Inject the content-type from its headers.
const BLOB_NEEDLE = 'const b=new Blob([g.data])';
const BLOB_REPLACEMENT =
	'const b=new Blob([g.data],g.headers&&g.headers["content-type"]?{type:g.headers["content-type"]}:{})';

// ---------------------------------------------------------------------------
// 3. Frontend: drop the bogus multipart header on small-file uploads
// ---------------------------------------------------------------------------
// Compiled v1.2.0 uploadObjects sends `headers:{"Content-Type":"multipart/form-data"}`
// with a raw File body. `onUploadProgress:f` (param name `f`) is unique to
// uploadObjects; multipartUpload uses `m`, so this won't touch chunked uploads.
const UPLOAD_NEEDLE = ',headers:{"Content-Type":"multipart/form-data"},onUploadProgress:f';
const UPLOAD_REPLACEMENT = ',onUploadProgress:f';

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
	let blobPatched = 0;
	let uploadPatched = 0;
	walk(dashboardDir, (fp) => {
		patchFile(
			fp,
			(c) => {
				let out = c;
				if (out.includes(BLOB_NEEDLE)) {
					const n = countOccurrences(out, BLOB_NEEDLE);
					if (n !== 1) {
						console.warn(
							`[patch-preview] WARN: expected 1 Blob needle in ${path.relative(pkgRoot, fp)}, found ${n}. Skipping Blob patch for this file.`,
						);
					} else {
						out = out.split(BLOB_NEEDLE).join(BLOB_REPLACEMENT);
					}
				}
				if (out.includes(UPLOAD_NEEDLE)) {
					const n = countOccurrences(out, UPLOAD_NEEDLE);
					if (n !== 1) {
						console.warn(
							`[patch-preview] WARN: expected 1 upload needle in ${path.relative(pkgRoot, fp)}, found ${n}. Skipping upload patch for this file.`,
						);
					} else {
						out = out.split(UPLOAD_NEEDLE).join(UPLOAD_REPLACEMENT);
					}
				}
				return out;
			},
			'frontend (blob type / upload header)',
		);
		const after = fs.readFileSync(fp, 'utf8');
		if (!after.includes(BLOB_NEEDLE)) blobPatched++;
		if (!after.includes(UPLOAD_NEEDLE)) uploadPatched++;
	});
	if (blobPatched === 0) {
		console.warn('[patch-preview] WARN: Blob MIME patch not applied. Bundle may have changed.');
		warned++;
	}
	if (uploadPatched === 0) {
		console.warn('[patch-preview] WARN: upload header patch not applied. Bundle may have changed.');
		warned++;
	}
} else {
	console.warn('[patch-preview] WARN: dashboard/ not found, frontend not patched.');
	warned++;
}

console.log(`[patch-preview] Done. Files changed: ${changed}, warnings: ${warned}.`);
