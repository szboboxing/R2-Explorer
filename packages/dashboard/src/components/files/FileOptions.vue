<template>
  <q-dialog v-model="deleteModal" @hide="reset">
    <q-card>
      <q-card-section class="row column" v-if="row">
        <q-avatar class="q-mb-md" icon="delete" color="red" text-color="white" />
        <span v-if="row.type === 'folder'" class="q-ml-sm">Are you sure you want to delete the folder <code>{{row.name}}</code>, and
          <code v-if="deleteFolderInnerFilesCount !== null">{{deleteFolderInnerFilesCount}}</code>
          <code v-else><q-spinner color="primary"/></code>
          files inside?</span>
        <span v-else class="q-ml-sm">Are you sure you want to delete the file <code>{{row.name}}</code>?</span>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat label="Cancel" color="primary" v-close-popup />
        <q-btn flat label="Delete" color="red" :loading="loading" @click="deleteConfirm" />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <q-dialog v-model="renameModal">
    <q-card style="min-width: 300px;">
      <q-card-section class="row column" v-if="row">
        <q-avatar class="q-mb-md" icon="edit" color="orange" text-color="white" />
        <div class="text-caption text-grey-8 q-mb-xs">
          {{ row.type === "folder" ? "重命名文件夹" : "重命名文件" }}
        </div>
        <q-input v-model="renameInput" label="新名称" autofocus enterkeyhint="done" @keyup.enter="renameConfirm" />
      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat label="取消" color="primary" v-close-popup @click="reset" />
        <q-btn flat label="下一步" color="orange" @click="renameConfirm" />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <q-dialog v-model="confirmRenameModal" persistent>
    <q-card style="min-width: 300px;">
      <q-card-section class="row items-start no-wrap" v-if="pendingRename">
        <q-icon name="help_outline" size="28px" color="orange" class="q-mr-sm q-mt-xs" />
        <div>
          <div class="text-body1">
            确定把{{ pendingRename.isFolder ? "文件夹" : "文件" }}
            <code>{{ pendingRename.oldName }}</code>
            改名为
            <code>{{ pendingRename.newName }}</code> 吗？
          </div>
          <div v-if="pendingRename.isFolder" class="text-caption text-grey-7 q-mt-xs">
            文件夹内的全部内容会一起迁移。
          </div>
        </div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat label="返回" color="primary" size="md" :disable="loading" @click="backToRenameInput" />
        <q-btn flat label="确定修改" color="orange" size="md" :loading="loading" @click="applyRename" />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <q-dialog v-model="updateMetadataModal" @hide="reset">
    <q-card style="min-width: 300px;">
      <q-card-section class="row column" v-if="row">
        <h6 class="q-mt-none q-mb-sm flex">HTTP Metadata <q-btn class="q-mr-none q-ml-auto" round size="sm" color="primary" icon="add" @click="updateHttpMetadata.push({key: '', value: ''})" /></h6>
        <div class="flex row" v-for="(val, index) in updateHttpMetadata" :key="index">
          <div>
            <q-input v-model="updateHttpMetadata[index].key" label="Key" />
          </div>
          <div>
            <q-input v-model="updateHttpMetadata[index].value" label="Value" />
          </div>
          <div class="flex">
            <q-btn class="q-my-auto" round size="sm" color="orange" icon="remove" @click="updateHttpMetadata.splice(index, 1)" />
          </div>
        </div>

        <h6 class="q-mt-xl q-mb-sm flex">Custom Metadata <q-btn class="q-mr-none q-ml-auto" round size="sm" color="primary" icon="add" @click="updateCustomMetadata.push({key: '', value: ''})" /></h6>
        <div class="flex row" v-for="(val, index) in updateCustomMetadata" :key="index">
          <div>
            <q-input v-model="updateCustomMetadata[index].key" label="Key" />
          </div>
          <div>
            <q-input v-model="updateCustomMetadata[index].value" label="Value" />
          </div>
          <div class="flex">
            <q-btn class="q-my-auto" round size="sm" color="orange" icon="remove" @click="updateCustomMetadata.splice(index, 1)" />
          </div>
        </div>

      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat label="Cancel" color="primary" v-close-popup />
        <q-btn flat label="Update Metadata" color="orange" :loading="loading" @click="updateConfirm" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script>
import { useQuasar } from "quasar";
import { ROOT_FOLDER, apiHandler, decode, encode } from "src/appUtils";
import { useMainStore } from "stores/main-store";
import { defineComponent } from "vue";

export default defineComponent({
	name: "FileOptions",
	data: () => ({
		row: null,
		deleteFolderContents: [],
		deleteModal: false,
		renameModal: false,
		confirmRenameModal: false,
		pendingRename: null,
		updateMetadataModal: false,
		deleteFolderInnerFilesCount: null,
		newFolderName: "",
		renameInput: "",
		updateCustomMetadata: [],
		updateHttpMetadata: [],
		loading: false,
	}),
	methods: {
		deleteObject: async function (row) {
			this.deleteModal = true;
			this.row = row;
			if (row.type === "folder") {
				this.deleteFolderContents = await apiHandler.fetchFile(
					this.selectedBucket,
					row.key,
					"",
				);
				this.deleteFolderInnerFilesCount = this.deleteFolderContents.length;
			}
		},
		renameObject: async function (row) {
			this.confirmRenameModal = false;
			this.pendingRename = null;
			this.renameModal = true;
			this.row = row;
			// console.log(row)
			this.renameInput = row.name;
		},
		updateMetadataObject: async function (row) {
			this.updateMetadataModal = true;
			this.row = row;
			if (row.httpMetadata) {
				this.updateHttpMetadata = Object.entries(row.httpMetadata).map(
					([key, value]) => {
						return { key: key, value: value };
					},
				);
			}
			if (row.customMetadata) {
				this.updateCustomMetadata = Object.entries(row.customMetadata).map(
					([key, value]) => {
						return { key: key, value: value };
					},
				);
			}
		},
		generateCopyName: (key, isFolder) => {
			if (isFolder) {
				const base = key.replace(/\/$/, "");
				return `${base} (copy)/`;
			}
			const lastDot = key.lastIndexOf(".");
			const lastSlash = key.lastIndexOf("/");
			if (lastDot > lastSlash + 1) {
				return `${key.substring(0, lastDot)} (copy)${key.substring(lastDot)}`;
			}
			return `${key} (copy)`;
		},
		duplicateObject: async function (row) {
			if (row.type === "folder") {
				const folderContents = await apiHandler.fetchFile(
					this.selectedBucket,
					row.key,
					"",
				);

				const sourcePrefix = row.key;
				const destPrefix = this.generateCopyName(sourcePrefix, true);

				const notif = this.q.notify({
					group: false,
					spinner: true,
					message: "Duplicating folder...",
					caption: "0%",
					timeout: 0,
				});

				await apiHandler.createFolder(destPrefix, this.selectedBucket);

				for (const [i, innerFile] of folderContents.entries()) {
					if (innerFile.key && !innerFile.key.endsWith("/")) {
						const newKey = innerFile.key.replace(sourcePrefix, destPrefix);
						await apiHandler.copyObject(
							this.selectedBucket,
							innerFile.key,
							newKey,
						);
					}
					notif({
						caption: `${Number.parseInt((i * 100) / folderContents.length)}%`,
					});
				}

				notif({
					icon: "done",
					spinner: false,
					caption: "100%",
					message: "Folder duplicated!",
					timeout: 2500,
				});
			} else {
				const destKey = this.generateCopyName(row.key, false);
				await apiHandler.copyObject(this.selectedBucket, row.key, destKey);
				this.q.notify({
					group: false,
					icon: "done",
					spinner: false,
					message: "File duplicated!",
					timeout: 2500,
				});
			}

			this.$bus.emit("fetchFiles");
		},
		// 第一步：校验名称并进入确认步骤。手机上多一层确认，
		// 同时主动收起键盘，避免首次点击被用于关闭键盘而看起来“没反应”
		renameConfirm: function () {
			const newName = (this.renameInput || "").trim();
			if (newName.length === 0) {
				return;
			}
			if (newName.includes("/")) {
				this.q.notify({
					group: false,
					icon: "error",
					message: "名称不能包含 /",
					timeout: 3000,
				});
				return;
			}

			const isFolder = this.row.type === "folder";
			// 文件夹的 key 以 "/" 结尾（如 "doc/"），先去掉再取父路径
			const parentPath = this.row.key
				.replace(/\/$/, "")
				.split("/")
				.slice(0, -1)
				.join("/");
			const parentPrefix = parentPath ? `${parentPath}/` : "";
			const newKey = `${parentPrefix}${newName}${isFolder ? "/" : ""}`;
			const oldKey = isFolder
				? `${this.row.key.replace(/\/$/, "")}/`
				: this.row.key;

			if (newKey === oldKey) {
				this.reset();
				return;
			}

			this.pendingRename = {
				oldKey,
				newKey,
				parentPrefix,
				oldName: this.row.name,
				newName,
				isFolder,
			};

			if (
				document.activeElement &&
				typeof document.activeElement.blur === "function"
			) {
				document.activeElement.blur();
			}
			this.renameModal = false;
			this.confirmRenameModal = true;
		},
		backToRenameInput: function () {
			this.confirmRenameModal = false;
			this.renameModal = true;
		},
		// 第二步：确认之后真正执行
		applyRename: async function () {
			if (!this.pendingRename || this.loading) {
				return;
			}

			const { oldKey, newKey, parentPrefix, newName, isFolder } =
				this.pendingRename;
			this.loading = true;

			try {
				if (!isFolder) {
					await apiHandler.renameObject(this.selectedBucket, oldKey, newKey);

					this.q.notify({
						group: false,
						icon: "done",
						message: "文件已重命名！",
						timeout: 2500,
					});
				} else {
					// 同名检查失败不应阻塞改名
					const siblings = await apiHandler
						.fetchFile(this.selectedBucket, parentPrefix, "/")
						.catch(() => []);
					if (
						siblings.some(
							(item) => item.type === "folder" && item.name === newName,
						)
					) {
						this.q.notify({
							group: false,
							icon: "error",
							message: `已存在同名文件夹「${newName}」`,
							timeout: 4000,
						});
						this.loading = false;
						return;
					}

					const renamed = await this.renameFolder(oldKey, newKey);
					if (renamed) {
						this.$bus.emit("folderRenamed", { oldKey, newKey });
					}
				}
			} catch (err) {
				this.q.notify({
					group: false,
					icon: "error",
					message: `重命名失败：${err.message || err}`,
					timeout: 5000,
				});
			}

			this.loading = false;
			this.$bus.emit("fetchFiles");
			this.reset();
		},
		// R2 没有目录重命名接口：把旧前缀下的对象全部复制到新前缀，再删除旧对象
		renameFolder: async function (oldFolderKey, newFolderKey) {
			const notif = this.q.notify({
				group: false,
				spinner: true,
				message: "正在重命名文件夹...",
				caption: "0%",
				timeout: 0,
			});

			// 用原始对象列表（不经过隐藏文件过滤 + 分页），确保目录内所有对象都被搬迁
			const contents = [];
			let cursor = null;
			do {
				const response = await apiHandler.listObjects(
					this.selectedBucket,
					oldFolderKey,
					"",
					cursor,
				);
				contents.push(...(response.data.objects || []));
				cursor = response.data.truncated ? response.data.cursor : null;
			} while (cursor);

			const total = contents.length || 1;

			try {
				// 先建新目录，空文件夹也能保留
				await apiHandler.createFolder(newFolderKey, this.selectedBucket);

				for (const [index, item] of contents.entries()) {
					if (item.key) {
						const destinationKey =
							newFolderKey + item.key.slice(oldFolderKey.length);
						if (item.key.endsWith("/")) {
							// 子目录标记也搬到新前缀，空子目录不会丢失
							if (item.key !== oldFolderKey) {
								await apiHandler.createFolder(
									destinationKey,
									this.selectedBucket,
								);
							}
						} else {
							await apiHandler.copyObject(
								this.selectedBucket,
								item.key,
								destinationKey,
							);
						}
					}
					notif({ caption: `${Number.parseInt(((index + 1) * 100) / total)}%` });
				}

				// 全部复制成功后再删除旧对象，避免中途失败丢数据
				for (const item of contents) {
					if (item.key) {
						await apiHandler.deleteObject(item.key, this.selectedBucket);
					}
				}
				await apiHandler.deleteObject(oldFolderKey, this.selectedBucket);

				notif({
					icon: "done",
					spinner: false,
					message: "文件夹已重命名！",
					caption: "100%",
					timeout: 2500,
				});
				return true;
			} catch (err) {
				notif({
					icon: "error",
					spinner: false,
					message: `文件夹重命名失败：${err.message || err}`,
					timeout: 5000,
				});
				return false;
			}
		},
		updateConfirm: async function () {
			this.loading = true;
			await apiHandler.updateMetadata(
				this.selectedBucket,
				this.row.key,
				this.updateCustomMetadata.reduce(
					(a, v) => ({ ...a, [v.key]: v.value }),
					{},
				),
				this.updateHttpMetadata.reduce(
					(a, v) => ({ ...a, [v.key]: v.value }),
					{},
				),
			);
			this.$bus.emit("fetchFiles");
			this.reset();
			this.q.notify({
				group: false,
				icon: "done", // we add an icon
				spinner: false, // we reset the spinner setting so the icon can be displayed
				message: "File Updated!",
				timeout: 2500, // we will timeout it in 2.5s
			});
		},
		deleteConfirm: async function () {
			if (this.row.type === "folder") {
				// When deleting folders, first must copy the objects, because the popup close forces a reset on properties
				const originalFolder = { ...this.row };
				const folderContents = [...this.deleteFolderContents];
				const folderContentsCount = this.deleteFolderInnerFilesCount;

				this.deleteModal = false;

				const notif = this.q.notify({
					group: false,
					spinner: true,
					message: "Deleting files...",
					caption: "0%",
					timeout: 0,
				});

				for (const [i, innerFile] of folderContents.entries()) {
					if (innerFile.key) {
						await apiHandler.deleteObject(innerFile.key, this.selectedBucket);
					}
					notif({
						caption: `${Number.parseInt((i * 100) / (folderContentsCount + 1))}%`, // +1 because still needs to delete the folder
					});
				}

				await apiHandler.deleteObject(originalFolder.key, this.selectedBucket);

				notif({
					icon: "done", // we add an icon
					spinner: false, // we reset the spinner setting so the icon can be displayed
					caption: "100%",
					message: "Folder deleted!",
					timeout: 2500, // we will timeout it in 2.5s
				});
			} else {
				this.deleteModal = false;
				await apiHandler.deleteObject(this.row.key, this.selectedBucket);
				this.q.notify({
					group: false,
					icon: "done", // we add an icon
					spinner: false, // we reset the spinner setting so the icon can be displayed
					message: "File deleted!",
					timeout: 2500, // we will timeout it in 2.5s
				});
			}

			this.$bus.emit("fetchFiles");
			this.reset();
		},
		reset: function () {
			this.loading = false;
			this.deleteModal = false;
			this.renameModal = false;
			this.confirmRenameModal = false;
			this.pendingRename = null;
			this.updateMetadataModal = false;
			this.renameInput = "";
			this.updateCustomMetadata = [];
			this.updateHttpMetadata = [];
			this.row = null;
			this.deleteFolderInnerFilesCount = null;
			this.deleteFolderContents = [];
		},
		onSubmit: async function () {
			await apiHandler.createFolder(
				`${this.selectedFolder + this.newFolderName}/`,
				this.selectedBucket,
			);
			this.$bus.emit("fetchFiles");
			this.modal = false;
		},
		open: function () {
			this.modal = true;
		},
	},
	computed: {
		selectedBucket: function () {
			return this.$route.params.bucket;
		},
		selectedFolder: function () {
			if (
				this.$route.params.folder &&
				this.$route.params.folder !== ROOT_FOLDER
			) {
				return decode(this.$route.params.folder);
			}
			return "";
		},
	},
	setup() {
		return {
			mainStore: useMainStore(),
			q: useQuasar(),
		};
	},
});
</script>

<style scoped>
code {
  background-color: #e9e9e9;
  padding: 0.25em;
}
</style>
