<template>
  <q-page class="">
    <div class="q-pa-md" ref="pageContainer" @scroll="handleScroll" style="height: 100vh; overflow-y: auto;">
      <div class="flex items-center q-mb-sm file-toolbar">
        <q-breadcrumbs class="col">
          <q-breadcrumbs-el style="cursor: pointer" v-for="obj in breadcrumbs" :key="obj.name" :label="obj.name" @click="breadcrumbsClick(obj)" />
        </q-breadcrumbs>
        <q-input
          dense
          outlined
          v-model="searchQuery"
          placeholder="按前缀搜索..."
          clearable
          class="q-mr-sm file-search"
          style="width: 200px"
          @keyup.enter="handleSearch"
          @clear="clearSearch"
        >
          <template v-slot:prepend>
            <q-icon name="search" class="cursor-pointer" @click="handleSearch" />
          </template>
        </q-input>
        <q-btn
          v-if="selectedFolder"
          flat
          dense
          icon="drive_file_rename_outline"
          color="primary"
          :label="$q.screen.lt.sm ? '重命名' : '重命名此文件夹'"
          @click="renameCurrentFolder"
        >
          <q-tooltip>重命名当前所在文件夹</q-tooltip>
        </q-btn>
        <q-btn
          flat
          dense
          icon="link"
          color="primary"
          :label="$q.screen.lt.sm ? '' : '管理分享'"
          @click="$refs.shareFile.openManageShares()"
        >
          <q-tooltip>查看和管理所有分享链接</q-tooltip>
        </q-btn>
      </div>

      <drag-and-drop ref="uploader">

        <q-table
          ref="table"
          :rows="rows"
          :columns="columns"
          row-key="name"
          :loading="loading"
          :hide-pagination="true"
          :rows-per-page-options="[0]"
          column-sort-order="da"
          :flat="true"
          table-class="file-list"
          @row-dblclick="openRowClick"
          @row-click="openRowDlbClick"
          @contextmenu.capture="markContextMenu"
        >

          <template v-slot:loading>
              <div class="full-width q-my-lg">
                  <h6 class="flex items-center justify-center">
                      <q-spinner
                              color="primary"
                              size="xl"
                      />
                  </h6>
              </div>
          </template>

          <template v-slot:no-data>
            <div class="full-width q-my-lg" v-if="!loading">
              <h6 class="flex items-center justify-center"><q-icon name="folder" color="orange" size="lg" />此文件夹为空</h6>
            </div>
          </template>

          <template v-slot:body-cell-name="prop">
            <td style="align-items: center">
              <div class="row items-center">
                <q-icon :name="prop.row.icon" size="sm" :color="prop.row.color" class="q-mr-xs" />
                <span class="file-name">{{prop.row.name}}</span>
              </div>
            </td>
          </template>

          <template v-slot:body-cell="prop">
            <q-td :props="prop">
              {{prop.value}}
            </q-td>
            <q-menu
              touch-position
              context-menu
            >
              <FileContextMenu :prop="prop" @openObject="openObject" @deleteObject="$refs.options.deleteObject" @renameObject="$refs.options.renameObject" @duplicateObject="$refs.options.duplicateObject" @updateMetadataObject="$refs.options.updateMetadataObject" @createShareLink="$refs.shareFile.openCreateShare" />
            </q-menu>
          </template>

          <template v-slot:body-cell-options="prop">
            <!-- 阻止点击 ⋮ 时冒泡到行，否则会同时触发“打开文件夹” -->
            <td class="text-right" @click.stop @mousedown.stop @touchstart.stop>
              <q-btn
                round
                flat
                icon="more_vert"
                :size="$q.screen.lt.sm ? 'md' : 'sm'"
                class="row-menu-btn"
              >
                <q-menu>
                  <FileContextMenu :prop="prop" @openObject="openObject" @deleteObject="$refs.options.deleteObject" @renameObject="$refs.options.renameObject" @duplicateObject="$refs.options.duplicateObject" @updateMetadataObject="$refs.options.updateMetadataObject" @createShareLink="$refs.shareFile.openCreateShare" />
                </q-menu>
              </q-btn>
            </td>
          </template>
        </q-table>

        <div v-if="loadingMore" class="q-pa-md text-center">
          <q-spinner color="primary" size="md" />
          <div class="q-mt-sm text-grey">加载更多文件...</div>
        </div>

        <div v-if="!hasMore && rows.length > 0 && !loading" class="q-pa-md text-center text-grey">
          没有更多文件了
        </div>

      </drag-and-drop>

    </div>
  </q-page>

  <file-preview ref="preview"/>
  <file-options ref="options" />
  <share-file ref="shareFile" />
</template>

<script>
import FileOptions from "components/files/FileOptions.vue";
import ShareFile from "components/files/ShareFile.vue";
import FilePreview from "components/preview/FilePreview.vue";
import DragAndDrop from "components/utils/DragAndDrop.vue";
import FileContextMenu from "pages/files/FileContextMenu.vue";
import { useQuasar } from "quasar";
import { useMainStore } from "stores/main-store";
import { defineComponent } from "vue";
import { ROOT_FOLDER, apiHandler, decode, encode } from "../../appUtils";

export default defineComponent({
	name: "FilesIndexPage",
	components: {
		FileContextMenu,
		FileOptions,
		DragAndDrop,
		FilePreview,
		ShareFile,
	},
	data: () => ({
		loading: false,
		loadingMore: false,
		rows: [],
		cursor: null,
		hasMore: true,
		searchQuery: "",
		menuOpenedAt: 0,
		columns: [
			{
				name: "name",
				required: true,
				label: "名称",
				align: "left",
				field: "name",
				sortable: true,
				sort: (a, b, rowA, rowB) => {
					if (rowA.type === "folder") {
						if (rowB.type === "folder") {
							// both are folders
							return a.localeCompare(b);
						}
						// only first is folder
						return 1;
					}
					if (rowB.type === "folder") {
						// only second is folder
						return -1;
					}
					// none is folder
					return a.localeCompare(b);
				},
			},
			{
				name: "lastModified",
				required: true,
				label: "最后修改时间",
				align: "left",
				field: "lastModified",
				sortable: true,
				classes: "gt-xs",
				headerClasses: "gt-xs",
				sort: (a, b, rowA, rowB) => {
					return rowA.timestamp - rowB.timestamp;
				},
			},
			{
				name: "size",
				required: true,
				label: "大小",
				align: "left",
				field: "size",
				sortable: true,
				classes: "gt-xs",
				headerClasses: "gt-xs",
				sort: (a, b, rowA, rowB) => {
					return rowA.sizeRaw - rowB.sizeRaw;
				},
			},
			{
				name: "options",
				label: "",
				sortable: false,
			},
		],
	}),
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
		searchPrefix: function () {
			return this.selectedFolder + this.searchQuery;
		},
		breadcrumbs: function () {
			if (this.selectedFolder) {
				return [
					{
						name: this.selectedBucket,
						path: "/",
					},
					...this.selectedFolder
						.split("/")
						.filter((obj) => obj !== "")
						.map((item, index, arr) => {
							return {
								name: item,
								path: `${arr
									.slice(0, index + 1)
									.join("/")
									.replace("Home/", "")}/`,
							};
						}),
				];
			}
			return [
				{
					name: this.selectedBucket,
					path: "/",
				},
			];
		},
	},
	watch: {
		selectedBucket(newVal) {
			this.searchQuery = "";
			this.resetAndFetchFiles();
		},
		selectedFolder(newVal) {
			this.searchQuery = "";
			this.resetAndFetchFiles();
		},
	},
	methods: {
		openRowClick: function (evt, row, index) {
			evt.preventDefault();
			if (this.isJustAfterContextMenu()) {
				return;
			}
			this.openObject(row);
		},
		openRowDlbClick: function (evt, row, index) {
			evt.preventDefault();
			// 手机长按触发右键菜单后，松手还会产生一次 click；忽略它，
			// 否则会弹出文件详情盖住重命名对话框，看起来像“改名没反应”。
			if (this.isJustAfterContextMenu()) {
				return;
			}
			this.$bus.emit("openFileDetails", row);
		},
		markContextMenu: function () {
			this.menuOpenedAt = Date.now();
		},
		isJustAfterContextMenu: function () {
			return this.menuOpenedAt > 0 && Date.now() - this.menuOpenedAt < 1200;
		},
		breadcrumbsClick: function (obj) {
			this.$router.push({
				name: "files-folder",
				params: { bucket: this.selectedBucket, folder: encode(obj.path) },
			});
		},
		rowClick: function (evt, row) {
			if (row.type === "folder") {
				this.$router.push({
					name: "files-folder",
					params: { bucket: this.selectedBucket, folder: encode(row.key) },
				});
			} else {
				// console.log(row)
				this.$refs.preview.openFile(row);
			}
		},
		openObject: function (row) {
			if (row.type === "folder") {
				this.$router.push({
					name: "files-folder",
					params: { bucket: this.selectedBucket, folder: encode(row.key) },
				});
			} else {
				// console.log(row)
				this.$refs.preview.openFile(row);
			}
		},
		resetAndFetchFiles: async function () {
			this.rows = [];
			this.cursor = null;
			this.hasMore = true;
			await this.fetchFiles();
		},
		handleSearch: function () {
			this.resetAndFetchFiles();
		},
		clearSearch: function () {
			this.searchQuery = "";
			this.resetAndFetchFiles();
		},
		fetchFiles: async function () {
			if (this.loading || this.loadingMore || !this.hasMore) {
				return;
			}

			this.loading = true;

			const result = await apiHandler.fetchFilePage(
				this.selectedBucket,
				this.searchPrefix,
				"/",
				this.cursor,
				this.selectedFolder,
			);

			this.rows = result.files;
			this.cursor = result.cursor;
			this.hasMore = result.truncated;
			this.loading = false;
		},
		loadMoreFiles: async function () {
			if (this.loadingMore || !this.hasMore || this.loading) {
				return;
			}

			this.loadingMore = true;

			const result = await apiHandler.fetchFilePage(
				this.selectedBucket,
				this.searchPrefix,
				"/",
				this.cursor,
				this.selectedFolder,
			);

			this.rows = [...this.rows, ...result.files];
			this.cursor = result.cursor;
			this.hasMore = result.truncated;
			this.loadingMore = false;
		},
		handleScroll: function (event) {
			const container = this.$refs.pageContainer;
			if (!container || this.loadingMore || !this.hasMore) {
				return;
			}

			const scrollTop = container.scrollTop;
			const scrollHeight = container.scrollHeight;
			const clientHeight = container.clientHeight;

			// Load more when user is within 200px of the bottom
			if (scrollTop + clientHeight >= scrollHeight - 200) {
				this.loadMoreFiles();
			}
		},
		openPreviewFromKey: async function () {
			let key = `${decode(this.$route.params.file)}`;
			if (this.selectedFolder && this.selectedFolder !== ROOT_FOLDER) {
				key = `${this.selectedFolder}${decode(this.$route.params.file)}`;
			}

			const file = await apiHandler.headFile(this.selectedBucket, key);
			this.$refs.preview.openFile(file);
		},
		// 手机端行内 ⋮ 容易被行点击吞掉，工具栏提供一个稳定的入口
		renameCurrentFolder: function () {
			if (!this.selectedFolder) {
				return;
			}
			const normalized = this.selectedFolder.replace(/\/+$/, "");
			if (!normalized) {
				return;
			}
			this.$refs.options.renameObject({
				type: "folder",
				key: `${normalized}/`,
				name: normalized.split("/").pop(),
			});
		},
		// 当前所在目录被改名后，跳转到新的路径，避免停留在一个已不存在的目录
		onFolderRenamed: function (payload) {
			const current = this.selectedFolder
				? `${this.selectedFolder.replace(/\/+$/, "")}/`
				: "";
			if (current && (current === payload.oldKey || current.startsWith(payload.oldKey))) {
				const newPath = payload.newKey + current.slice(payload.oldKey.length);
				this.$router.replace({
					name: "files-folder",
					params: { bucket: this.selectedBucket, folder: encode(newPath) },
				});
			}
		},
	},
	created() {
		this.resetAndFetchFiles();
	},
	mounted() {
		this.$refs.table.sort("name");

		this.$bus.on("fetchFiles", this.resetAndFetchFiles);
		this.$bus.on("folderRenamed", this.onFolderRenamed);

		if (this.$route.params.file) {
			this.openPreviewFromKey();
		}
	},
	beforeUnmount() {
		this.$bus.off("fetchFiles");
		this.$bus.off("folderRenamed", this.onFolderRenamed);
	},
	setup() {
		return {
			mainStore: useMainStore(),
			q: useQuasar(),
		};
	},
});
</script>

<style>
.file-list table , .file-list tbody , .file-list thead {
  width: 100%;
  display: block;
}


.file-list td:first-of-type, .file-list th:first-of-type {
  overflow-x: hidden;
  white-space: nowrap;
  flex-grow: 1;
  text-overflow: ellipsis;
}

.file-list tr {
  display: flex;
  width: 100%;
  justify-content: center;

}

.file-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 触摸设备上给 ⋮ 留出更大的可点区域，避免点在行的空白处触发打开文件夹 */
.row-menu-btn {
  min-width: 40px;
  min-height: 40px;
}

/* Phone layout: stack the toolbar and let long file names wrap instead of
   being squeezed behind the (now hidden) date/size columns. */
@media (max-width: 599px) {
  .file-toolbar {
    flex-wrap: wrap;
    row-gap: 8px;
  }

  .file-search {
    order: 3;
    width: 100% !important;
    margin-right: 0 !important;
  }

  .file-list td,
  .file-list th {
    padding: 8px 6px;
  }

  .file-list td:first-of-type,
  .file-list th:first-of-type {
    white-space: normal;
    word-break: break-all;
  }

  .file-name {
    white-space: normal;
    word-break: break-all;
    overflow: visible;
  }

  .file-list tr {
    justify-content: flex-start;
  }
}
</style>
