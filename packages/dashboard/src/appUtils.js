import { api } from "boot/axios";
import { useMainStore } from "stores/main-store";

export const ROOT_FOLDER = "IA=="; // IA== is a space

// Map a file name to a Material icon + colour so the list shows a meaningful
// icon per file type instead of one generic icon for everything.
const FILE_ICON_RULES = [
	{ exts: ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "svg", "heic"], icon: "image", color: "purple" },
	{ exts: ["pdf"], icon: "picture_as_pdf", color: "red" },
	{ exts: ["doc", "docx", "rtf", "odt"], icon: "description", color: "blue" },
	{ exts: ["xls", "xlsx", "csv", "ods"], icon: "table_chart", color: "green" },
	{ exts: ["ppt", "pptx", "odp"], icon: "slideshow", color: "orange" },
	{ exts: ["txt", "md", "log"], icon: "article", color: "grey" },
	{ exts: ["json", "xml", "yml", "yaml", "js", "ts", "css", "html", "htm", "sh", "py", "java", "go", "rs", "c", "cpp", "php"], icon: "code", color: "indigo" },
	{ exts: ["zip", "rar", "7z", "tar", "gz", "bz2", "xz"], icon: "folder_zip", color: "brown" },
	{ exts: ["mp3", "wav", "flac", "aac", "m4a", "ogg", "opus"], icon: "audiotrack", color: "teal" },
	{ exts: ["mp4", "mov", "mkv", "webm", "avi", "flv", "wmv", "m4v"], icon: "movie", color: "pink" },
	{ exts: ["eml", "msg"], icon: "email", color: "cyan" },
	{ exts: ["apk", "exe", "msi", "dmg", "pkg", "deb", "rpm"], icon: "apps", color: "blue-grey" },
];

function iconForFilename(name) {
	const extension = (name.split(".").pop() || "").toLowerCase();
	for (const rule of FILE_ICON_RULES) {
		if (rule.exts.includes(extension)) {
			return { icon: rule.icon, color: rule.color };
		}
	}
	return { icon: "insert_drive_file", color: "grey" };
}

function mapFile(obj, prefix) {
	const date = new Date(obj.uploaded);
	const name = obj.key.replace(prefix, "");
	const { icon, color } = iconForFilename(name);

	return {
		...obj,
		hash: encode(obj.key),
		nameHash: encode(obj.key.replace(prefix, "")),
		name,
		lastModified: timeSince(date),
		timestamp: date.getTime(),
		size: bytesToSize(obj.size),
		sizeRaw: obj.size,
		type: "file",
		icon,
		color,
	};
}

export function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function retryWithBackoff(
	operation,
	maxAttempts = 3,
	initialDelay = 1000,
	maxDelay = 10000,
	backoffFactor = 2,
) {
	let lastError = null;

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		try {
			return await operation();
		} catch (error) {
			lastError = error instanceof Error ? error : new Error(String(error));

			if (attempt === maxAttempts) {
				throw lastError;
			}

			// Calculate delay with exponential backoff
			const delay = Math.min(
				initialDelay * Math.pow(backoffFactor, attempt - 1),
				maxDelay,
			);

			// Wait before next attempt
			await new Promise((resolve) => setTimeout(resolve, delay));
		}
	}

	// This line should never be reached due to the throw above
	throw lastError || new Error("Unexpected error in retryWithBackoff");
}

export const timeSince = (date) => {
	const seconds = Math.floor((new Date() - date) / 1000);

	let interval = seconds / 31536000;
	let calc;

	if (interval > 1) {
		// calc = Math.floor(interval)
		// return calc + (calc === 1 ? ' year' : ' years')
		return date.toLocaleDateString();
	}
	interval = seconds / 2592000;
	if (interval > 1) {
		// calc = Math.floor(interval)
		// return calc + (calc === 1 ? ' month' : ' months')
		return date.toLocaleDateString();
	}
	interval = seconds / 86400;
	if (interval > 1) {
		// calc = Math.floor(interval)
		// return calc + (calc === 1 ? ' day' : ' days')
		return date.toLocaleDateString();
	}
	interval = seconds / 3600;
	if (interval > 1) {
		calc = Math.floor(interval);
		return calc + (calc === 1 ? " hour" : " hours");
	}
	interval = seconds / 60;
	if (interval > 1) {
		calc = Math.floor(interval);
		return calc + (calc === 1 ? " minute" : " minutes");
	}

	calc = Math.floor(interval);
	return calc + (calc === 1 ? " second" : " seconds");
};
export const bytesToSize = (bytes) => {
	const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
	if (bytes === 0) return "0 Byte";
	const i = Number.parseInt(Math.floor(Math.log(bytes) / Math.log(1024)));
	return `${Math.round(bytes / 1024 ** i, 2)} ${sizes[i]}`;
};

export const bytesToMegabytes = (bytes) => {
	return Math.round(bytes / 1024 ** 2);
};

export const encode = (key) => {
	if (key && key !== "/" && key.startsWith("/")) {
		// File keys should never start with /
		key = key.slice(1);
	}
	return btoa(unescape(encodeURIComponent(key)));
};

export const decode = (key) => {
	return decodeURIComponent(escape(atob(key)));
};

// Base64 can contain "/" and "+", which would split the API path into extra
// segments (e.g. /api/buckets/files/abc/def) and make the worker return the
// SPA HTML instead of the object. Percent-encoding keeps the key as a single
// path segment; the worker decodes it back before atob().
export const encodePath = (key) => encodeURIComponent(encode(key));

export const apiHandler = {
	createFolder: (key, bucket) => {
		return api.post(`/buckets/${bucket}/folder`, {
			key: encode(key),
		});
	},
	deleteObject: (key, bucket) => {
		return api.post(`/buckets/${bucket}/delete`, {
			key: encode(key),
		});
	},
	downloadFile: (
		bucket,
		key,
		previewConfig,
		onDownloadProgress,
		abortControl,
	) => {
		const extra = {};
		if (
			previewConfig.downloadType === "objectUrl" ||
			previewConfig.downloadType === "blob" ||
			previewConfig.downloadType === "arraybuffer"
		) {
			extra.responseType = "arraybuffer";
		}
		if (abortControl) {
			extra.signal = abortControl.signal;
		}
		if (onDownloadProgress) {
			extra.onDownloadProgress = onDownloadProgress;
		}

		return api.get(`/buckets/${bucket}/${encodePath(key)}`, extra);
	},
	headFile: async (bucket, key) => {
		let prefix = "";
		if (key.includes("/")) {
			prefix = key.replace(key.split("/").pop(), "");
		}

		const resp = await api.get(`/buckets/${bucket}/${encodePath(key)}/head`);

		if (resp.status === 200) {
			return mapFile(resp.data, prefix);
		}
	},
	renameObject: (bucket, oldKey, newKey) => {
		return api.post(`/buckets/${bucket}/move`, {
			oldKey: encode(oldKey),
			newKey: encode(newKey),
		});
	},
	copyObject: (bucket, sourceKey, destinationKey) => {
		return api.post(`/buckets/${bucket}/copy`, {
			sourceKey: encode(sourceKey),
			destinationKey: encode(destinationKey),
		});
	},
	updateMetadata: async (bucket, key, customMetadata, httpMetadata = {}) => {
		let prefix = "";
		if (key.includes("/")) {
			prefix = key.replace(key.split("/").pop(), "");
		}

		const resp = await api.post(`/buckets/${bucket}/${encodePath(key)}`, {
			customMetadata: customMetadata,
			httpMetadata: httpMetadata,
		});

		if (resp.status === 200) {
			return mapFile(resp.data, prefix);
		}
	},
	multipartCreate: (file, key, bucket) => {
		return api.post(`/buckets/${bucket}/multipart/create`, null, {
			params: {
				key: encode(key),
				httpMetadata: encode(
					JSON.stringify({
						contentType: file.type,
					}),
				),
			},
		});
	},
	multipartComplete: (file, key, bucket, parts, uploadId) => {
		return api.post(`/buckets/${bucket}/multipart/complete`, {
			key: encode(key),
			uploadId,
			parts,
		});
	},
	multipartUpload: (uploadId, partNumber, bucket, key, chunk, callback) => {
		return api.post(`/buckets/${bucket}/multipart/upload`, chunk, {
			params: {
				key: encode(key),
				uploadId,
				partNumber,
			},
			onUploadProgress: callback,
			headers: {
				"Content-Type": "multipart/form-data",
			},
		});
	},
	uploadObjects: async (file, key, bucket, callback) => {
		// The axios build used by the dashboard fails to recognise File
		// instances (its isFile() helper returns false), so a File is treated as
		// a plain object and JSON-serialised to "{}" — the upload then stores a
		// 2-byte object. Converting to a Blob (which axios passes through
		// untouched) avoids the problem and also drops the bogus
		// multipart/form-data wrapper that previously stored only the boundary.
		const contentType = (file && file.type) || "application/octet-stream";
		const body =
			file && typeof file.slice === "function"
				? file.slice(0, file.size, contentType)
				: file;

		return await retryWithBackoff(
			async () => {
				return await api.post(`/buckets/${bucket}/upload`, body, {
					params: {
						key: encode(key),
						httpMetadata: encode(
							JSON.stringify({
								contentType,
							}),
						),
					},
					onUploadProgress: callback,
				});
			},
			5,
			1000,
			10000,
			2,
		);
	},
	listObjects: async (bucket, prefix, delimiter = "/", cursor = null) => {
		return await api.get(
			`/buckets/${bucket}?include=customMetadata&include=httpMetadata`,
			{
				params: {
					delimiter: delimiter,
					prefix: prefix && prefix !== "/" ? encode(prefix) : "",
					cursor: cursor,
				},
			},
		);
	},
	fetchFilePage: async (
		bucket,
		prefix,
		delimiter = "/",
		cursor = null,
		displayPrefix = null,
	) => {
		const mainStore = useMainStore();
		const contentFiles = [];
		const contentFolders = [];
		const namePrefix = displayPrefix !== null ? displayPrefix : prefix;

		const response = await apiHandler.listObjects(
			bucket,
			prefix,
			delimiter,
			cursor,
		);

		if (response.data.objects) {
			const files = response.data.objects
				.filter((obj) => {
					return (
						!(obj.key.endsWith("/") && delimiter !== "") && obj.key !== prefix
					); // Remove selected folder when delimiter is defined
				})
				.map((obj) => mapFile(obj, namePrefix))
				.filter((obj) => {
					// Remove hidden files
					return !(
						mainStore.showHiddenFiles !== true && obj.name.startsWith(".")
					);
				});

			for (const f of files) {
				contentFiles.push(f);
			}
		}

		if (response.data.delimitedPrefixes) {
			const folders = response.data.delimitedPrefixes
				.map((obj) => ({
					name: obj.replace(namePrefix, "").replace(/\/$/, ""),
					hash: encode(obj),
					key: obj,
					lastModified: "--",
					timestamp: 0,
					size: "--",
					sizeRaw: 0,
					type: "folder",
					icon: "folder",
					color: "orange",
				}))
				.filter((obj) => {
					// Remove hidden files
					return !(
						mainStore.showHiddenFiles !== true && obj.name.startsWith(".")
					);
				});

			for (const f of folders) {
				contentFolders.push(f);
			}
		}

		return {
			files: [...contentFolders, ...contentFiles],
			truncated: response.data.truncated,
			cursor: response.data.cursor,
		};
	},
	fetchFile: async (bucket, prefix, delimiter = "/") => {
		const mainStore = useMainStore();
		let truncated = true;
		let cursor = null;
		const contentFiles = [];
		const contentFolders = [];

		while (truncated) {
			const response = await apiHandler.listObjects(
				bucket,
				prefix,
				delimiter,
				cursor,
			);

			truncated = response.data.truncated;
			cursor = response.data.cursor;

			if (response.data.objects) {
				const files = response.data.objects
					.filter((obj) => {
						return (
							!(obj.key.endsWith("/") && delimiter !== "") && obj.key !== prefix
						); // Remove selected folder when delimiter is defined
					})
					.map((obj) => mapFile(obj, prefix))
					.filter((obj) => {
						// Remove hidden files
						return !(
							mainStore.showHiddenFiles !== true && obj.name.startsWith(".")
						);
					});

				for (const f of files) {
					contentFiles.push(f);
				}
			}

			if (response.data.delimitedPrefixes) {
				const folders = response.data.delimitedPrefixes
					.map((obj) => ({
						name: obj.replace(prefix, "").replace(/\/$/, ""),
						hash: encode(obj),
						key: obj,
						lastModified: "--",
						timestamp: 0,
						size: "--",
						sizeRaw: 0,
						type: "folder",
						icon: "folder",
						color: "orange",
					}))
					.filter((obj) => {
						// Remove hidden files
						return !(
							mainStore.showHiddenFiles !== true && obj.name.startsWith(".")
						);
					});

				for (const f of folders) {
					contentFolders.push(f);
				}
			}
		}

		return [...contentFolders, ...contentFiles];
	},
	createShareLink: (bucket, key, options) => {
		return api.post(`/buckets/${bucket}/${encodePath(key)}/share`, options);
	},
	listShares: (bucket) => {
		return api.get(`/buckets/${bucket}/shares`);
	},
	deleteShareLink: (bucket, shareId) => {
		return api.delete(`/buckets/${bucket}/share/${shareId}`);
	},
};
