<template>
  <q-dialog
    v-model="open"
    full-width
    full-height
    @hide="close"
  >
    <q-card class="flex column">
      <q-card-section class="row items-center q-p-sm bg-grey-3" style="font-size: 20px">

        <div>{{ filename }}</div>

        <template v-if="editMode">
          <q-btn icon="delete" label="取消" size="md" class="q-ml-md" color="red" dense @click="cancelEdit" />
          <q-btn icon="save" label="保存" size="md" class="q-ml-md" color="green" dense @click="saveEdit" />
        </template>
        <template v-else>
          <q-btn icon="edit" label="编辑" size="md" class="q-ml-md" color="orange" dense @click="enableEdit" />
        </template>

        <q-space />
        <q-btn icon="close" size="md" round dense v-close-popup />
      </q-card-section>

      <q-card-section class="scroll" style="flex: 1">
        <template v-if="fileData === undefined && type">

          <div class="text-center q-my-lg">
            <q-spinner
              color="primary"
              size="3em"
            />
          </div>

          <div class="text-center q-my-lg">
            <q-linear-progress stripe size="10px" :value="downloadProgress" />
          </div>

        </template>
        <template v-else>
          <template v-if="editMode">
            <div class="flex column" style="height: 100%">
              <q-card class="bg-orange-2" flat square>
                <q-card-section>
                  文本编辑功能仍处于测试阶段！
                </q-card-section>
              </q-card>
              <div class="file-edit">
                <q-input
                  v-model="fileDataEdited"
                  filled
                  outlined
                  type="textarea"
                />
              </div>
            </div>
          </template>

          <template v-else-if="type === 'pdf'">
            <iframe :src="fileData" class="pdf-frame" title="PDF"></iframe>
          </template>

          <template v-else-if="type === 'image'">
            <div class="image-viewer">
              <div class="image-toolbar">
                <q-btn dense flat icon="fit_screen" label="适应" @click="setZoom('fit')" />
                <q-btn dense flat icon="crop_original" label="1:1" @click="setZoom('actual')" />
                <q-btn dense flat icon="zoom_out" @click="zoomOut" />
                <q-btn dense flat icon="zoom_in" @click="zoomIn" />
                <span class="zoom-label">{{ Math.round(zoom * 100) }}%</span>
              </div>
              <div class="image-stage" ref="imageStage" @wheel.prevent="onWheel">
                <img
                  :src="fileData"
                  :style="imageStyle"
                  class="preview-image"
                  draggable="false"
                  @load="onImageLoad"
                />
              </div>
            </div>
          </template>

          <template v-else-if="type === 'docx'">
            <div class="docx-viewer" ref="docxContainer"></div>
          </template>

          <template v-else-if="type === 'doclegacy'">
            <q-card class="bg-orange-2" flat square>
              <q-card-section>
                旧版 .doc 格式暂不支持在线预览，请下载后使用 Word 打开。
              </q-card-section>
            </q-card>
          </template>

          <template v-else-if="type === 'unsupported'">
            <q-card class="bg-orange-2" flat square>
              <q-card-section>
                该文件类型暂不支持在线预览，请下载后查看。
              </q-card-section>
            </q-card>
          </template>

          <template v-else-if="type === 'audio'">
            <div class="text-center">
              <audio controls>
                <source :src="fileData">
                Your browser does not support the audio element.
              </audio>
            </div>
          </template>

          <template v-else-if="type === 'video'">
            <div class="text-center">
              <video controls style="max-width: 100%; height: auto">
                <source :src="fileData">
                Your browser does not support the video tag.
              </video>
            </div>
          </template>

          <template v-else-if="type === 'text'">
            <div v-html="fileData.replaceAll('\n', '<br>')"></div>
          </template>

          <template v-else-if="type === 'json'">
            <pre v-html="JSON.stringify(fileData, null, 2)"></pre>
          </template>

          <template v-else-if="type === 'html'">
            <pre v-html="fileData"></pre>
          </template>

          <template v-else-if="type === 'markdown'">
            <div class="markdown" v-html="markdownParser(fileData)"></div>
          </template>

          <template v-else-if="type === 'csv'">
            <div class="markdown" v-html="csvParser(fileData)"></div>
          </template>

          <template v-else-if="type === 'logs'">
            <log-gz :filedata="fileData" />
          </template>

          <template v-else-if="type === 'email'">
            <email-viewer :filedata="fileData" />
          </template>

          <template v-else-if="fileData">
            <div class="flex column" style="height: 100%; flex-wrap: nowrap; max-width: 100%; line-break: anywhere;">
              <q-card class="bg-orange-2" flat square>
                <q-card-section>
                  未知文件类型，将以文本方式打开。
                </q-card-section>
              </q-card>
              <div class="file-edit">
                <div v-html="fileData.replaceAll('\n', '<br>')"></div>
              </div>
            </div>
          </template>
        </template>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<script>
import EmailViewer from "components/preview/EmailViewer.vue";
import LogGz from "components/preview/logGz.vue";
import { useQuasar } from "quasar";
import {
	ROOT_FOLDER,
	apiHandler,
	bytesToMegabytes,
	decode,
} from "src/appUtils";
import { parseMarkdown } from "src/parsers/markdown";

export default {
	components: {
		LogGz,
		EmailViewer,
	},
	data: () => ({
		open: false,
		editMode: false,

		downloadProgress: 0,
		abortControl: undefined,
		type: undefined,
		file: undefined,
		filename: undefined,
		fileData: undefined,
		fileDataEdited: undefined,

		// image zoom state
		zoom: 1,
		zoomMode: "fit",
		naturalWidth: 0,
		naturalHeight: 0,

		previewConfig: [
			{
				extensions: ["png", "jpg", "jpeg", "webp", "avif", "gif", "bmp", "svg"],
				type: "image",
				downloadType: "objectUrl",
			},
			{
				extensions: ["mp3"],
				type: "audio",
				downloadType: "objectUrl",
			},
			{
				extensions: ["mp4", "ogg"],
				type: "video",
				downloadType: "objectUrl",
			},
			{
				extensions: ["pdf"],
				type: "pdf",
				downloadType: "objectUrl",
			},
			{
				extensions: ["docx"],
				type: "docx",
				downloadType: "arraybuffer",
			},
			{
				extensions: ["doc"],
				type: "doclegacy",
				downloadType: "blob",
			},
			{
				extensions: [
					"xls",
					"xlsx",
					"ods",
					"ppt",
					"pptx",
					"odp",
					"zip",
					"rar",
					"7z",
					"tar",
					"gz",
					"bz2",
					"xz",
					"exe",
					"msi",
					"apk",
					"dmg",
					"pkg",
					"deb",
					"rpm",
				],
				type: "unsupported",
				downloadType: "blob",
			},
			{
				extensions: ["txt"],
				type: "text",
				downloadType: "text",
			},
			{
				extensions: ["md"],
				type: "markdown",
				downloadType: "text",
			},
			{
				extensions: ["csv"],
				type: "csv",
				downloadType: "text",
			},
			{
				extensions: ["json"],
				type: "json",
				downloadType: "text",
			},
			{
				extensions: ["html"],
				type: "html",
				downloadType: "text",
			},
			{
				extensions: ["log.gz"],
				type: "logs",
				downloadType: "blob",
			},
			{
				extensions: ["eml"],
				type: "email",
				downloadType: "text",
			},
		],
	}),
	methods: {
		getType(filename) {
			for (const config of this.previewConfig) {
				for (const extension of config.extensions) {
					if (filename.toLowerCase().endsWith(extension)) {
						return { type: config.type, downloadType: config.downloadType };
					}
				}
			}

			// Open unknown files as text
			return {
				type: "unknown",
				downloadType: "text",
			};
		},
		async openFile(file) {
			if (bytesToMegabytes(file.size) > 200) {
				this.q.notify({
					message: "File is too big to preview.",
					color: "orange",
				});

				return;
			}

			const previewConfig = this.getType(file.name);
			// if (previewConfig === undefined) {
			//   this.q.notify({
			//     message: "File preview is not supported.",
			//     color: "orange"
			//   });
			//
			//   return;
			// }

			this.abortControl = new AbortController();

			await this.$router.push({
				name: "files-file",
				params: {
					bucket: this.$route.params.bucket,
					folder: this.$route.params.folder || ROOT_FOLDER,
					file: file.nameHash,
				},
			});

			// This needs to be set before download to open the modal
			this.filename = file.name;
			this.file = file;
			this.open = true;

			if (previewConfig) {
				this.type = previewConfig.type;

				// Legacy .doc and binary office / archive formats can't be
				// rendered client side — show a hint instead of downloading
				// the whole file (or dumping binary content as text).
				if (
					previewConfig.type === "doclegacy" ||
					previewConfig.type === "unsupported"
				) {
					this.fileData = true;
					return;
				}

				const response = await apiHandler.downloadFile(
					this.$route.params.bucket,
					file.key,
					previewConfig,
					(progressEvent) => {
						this.downloadProgress = progressEvent.loaded / progressEvent.total;
					},
					this.abortControl,
				);

				let data;
				if (previewConfig.downloadType === "objectUrl") {
					const blobType = response.headers?.["content-type"] || "";
					const blob = new Blob(
						[response.data],
						blobType ? { type: blobType } : {},
					);
					data = URL.createObjectURL(blob);
				} else if (previewConfig.downloadType === "blob") {
					data = response.data;
				} else {
					data = response.data;
				}

				this.fileData = data;

				if (previewConfig.type === "docx") {
					await this.renderDocx(data);
				}
			}
		},
		async renderDocx(buffer) {
			await this.$nextTick();
			const container = this.$refs.docxContainer;
			if (!container) {
				return;
			}

			container.innerHTML = "";

			try {
				// Loaded on demand so the base bundle stays small.
				const { renderAsync } = await import("docx-preview");
				await renderAsync(buffer, container, container, {
					className: "docx",
					inWrapper: true,
					breakPages: true,
					ignoreLastRenderedPageBreak: false,
				});
			} catch (e) {
				container.innerHTML =
					'<div class="text-negative q-pa-md">无法解析该 .docx 文件，请下载后使用 Word 查看。</div>';
			}
		},
		onImageLoad(event) {
			const img = event.target;
			this.naturalWidth = img.naturalWidth || img.width;
			this.naturalHeight = img.naturalHeight || img.height;
			this.$nextTick(() => this.setZoom("fit"));
		},
		setZoom(mode) {
			if (mode === "actual") {
				this.zoomMode = "manual";
				this.zoom = 1;
				return;
			}

			const stage = this.$refs.imageStage;
			if (!stage || !this.naturalWidth) {
				return;
			}

			const availableWidth = stage.clientWidth - 16;
			const availableHeight = stage.clientHeight - 16;
			if (availableWidth <= 0 || availableHeight <= 0) {
				return;
			}

			this.zoomMode = "fit";
			this.zoom = Math.min(
				availableWidth / this.naturalWidth,
				availableHeight / this.naturalHeight,
				1,
			);
		},
		zoomIn() {
			this.zoomMode = "manual";
			this.zoom = Math.min(this.zoom * 1.25, 8);
		},
		zoomOut() {
			this.zoomMode = "manual";
			this.zoom = Math.max(this.zoom / 1.25, 0.05);
		},
		onWheel(event) {
			if (event.deltaY < 0) {
				this.zoomIn();
			} else {
				this.zoomOut();
			}
		},
		onResize() {
			if (this.open && this.type === "image" && this.zoomMode === "fit") {
				this.setZoom("fit");
			}
		},
		close() {
			if (this.abortControl) {
				this.abortControl.abort();
			}

			this.cancelEdit();

			// console.log('call')
			if (this.$route.params.file) {
				if (this.$route.params.folder === ROOT_FOLDER) {
					// File was in root folder, mount files home
					this.$router.push({
						name: "files-home",
						params: {
							bucket: this.$route.params.bucket,
						},
					});
				} else {
					// File was in folder, mount that folder
					this.$router.push({
						name: "files-folder",
						params: {
							bucket: this.$route.params.bucket,
							folder: this.$route.params.folder,
						},
					});
				}
			}

			this.type = undefined;
			this.fileData = undefined;
			this.filename = undefined;
			this.abortControl = undefined;
			this.downloadProgress = 0;
			this.zoom = 1;
			this.zoomMode = "fit";
			this.naturalWidth = 0;
			this.naturalHeight = 0;
		},
		markdownParser(text) {
			return parseMarkdown(text);
		},
		csvParser: (text) => {
			let result = "";
			const rows = text.split("\n");
			if (rows.length === 0) {
				return "<h2>Empty csv</h2>";
			}

			for (const [index, row] of rows.entries()) {
				let line = "";
				const columns = row
					.split(/(\s*"[^"]+"\s*|\s*[^,]+|,)(?=,|$)/g)
					.filter((item) => {
						return item !== "" && item !== ",";
					});

				for (const col of columns) {
					if (index === 0) {
						line += `<th>${col.replaceAll('"', "")}</th>`;
					} else {
						line += `<td>${col.replaceAll('"', "")}</td>`;
					}
				}

				result += `<tr>${line}</tr>`;
			}

			return `<table class="table">${result}</table>`;
		},

		// Edit functions
		enableEdit: function () {
			if (typeof this.fileData === "object") {
				this.fileDataEdited = JSON.stringify(this.fileData, null, 2);
			} else {
				this.fileDataEdited = this.fileData;
			}
			this.editMode = true;
		},
		cancelEdit: function () {
			this.editMode = false;
			this.fileDataEdited = undefined;
		},
		validateEdit: (type, content) => {
			if (type === "json") {
				try {
					JSON.parse(content);
					return true;
				} catch (e) {
					return false;
				}
			}

			return true;
		},
		saveEdit: async function () {
			const isValid = this.validateEdit(this.type, this.fileDataEdited);
			if (!isValid) {
				this.q.notify({
					type: "negative",
					message: `Content is not valid ${this.type}.`,
				});
				return;
			}

			const notif = this.q.notify({
				group: false,
				spinner: true,
				message: "Updating file...",
				caption: "0%",
				timeout: 0,
			});

			const blobProperties = {};
			if (this.file.httpMetadata?.contentType) {
				blobProperties["type"] = this.file.httpMetadata?.contentType;
			}
			const newFile = new Blob([this.fileDataEdited], blobProperties);

			await apiHandler.uploadObjects(
				newFile,
				this.file.key,
				this.selectedBucket,
				(progressEvent) => {
					notif({
						caption: `${Number.parseInt((progressEvent.loaded * 100) / newFile.size)}%`,
					});
				},
			);

			notif({
				icon: "done", // we add an icon
				spinner: false, // we reset the spinner setting so the icon can be displayed
				caption: "100%",
				message: "File updated!",
				timeout: 5000, // we will timeout it in 5s
			});

			this.cancelEdit();
			this.openFile(this.file);
		},
	},
	computed: {
		selectedBucket: function () {
			return this.$route.params.bucket;
		},
		imageStyle: function () {
			if (!this.naturalWidth) {
				return {};
			}

			return {
				width: `${this.naturalWidth * this.zoom}px`,
				height: "auto",
				maxWidth: "none",
			};
		},
	},
	mounted() {
		window.addEventListener("resize", this.onResize);
	},
	beforeUnmount() {
		window.removeEventListener("resize", this.onResize);
	},
	setup() {
		return {
			q: useQuasar(),
		};
	},
};
</script>

<style lang="scss">
.image-viewer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.image-toolbar {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  padding: 4px 8px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.08);
  background: #fafafa;
}

.zoom-label {
  margin-left: 8px;
  min-width: 48px;
  font-size: 13px;
  color: #666;
}

.image-stage {
  display: flex;
  flex: 1 1 auto;
  align-items: flex-start;
  justify-content: center;
  min-height: 0;
  padding: 8px;
  overflow: auto;
  background: #f5f5f5;
}

.pdf-frame {
  width: 100%;
  height: 100%;
  min-height: 70vh;
  border: 0;
}

.docx-viewer {
  height: 100%;
  padding: 8px;
  overflow: auto;
  background: #f0f0f0;
}

.preview-image {
  display: block;
  margin: auto;
  max-width: none;
  user-select: none;
}

.markdown > img {
  width: 100%;
  height: auto;
}

.file-edit {
  flex: 1;

  > .q-field {
    height: 100%;

    .q-field__control {
      height: 100%;

      textarea {
        resize: none;
      }
    }
  }
}
</style>
