<template>
  <div class="q-pa-md" style="height: 100%">
    <div class="flex column" style="height: 100%">
      <q-btn v-if="mainStore.apiReadonly" color="red" stack class="q-mb-lg" label="只读模式" />
      <q-btn v-else color="green" icon="add" stack class="q-mb-lg" label="新建">
        <q-menu>
          <q-list>
            <q-item clickable v-close-popup @click="$refs.createFile.open()">
              <q-item-section>
                <q-item-label>
                  <q-icon name="note_add" size="sm" />
                  新建文件
                </q-item-label>
              </q-item-section>
            </q-item>
            <q-item clickable v-close-popup @click="$refs.createFolder.open()">
              <q-item-section>
                <q-item-label>
                  <q-icon name="create_new_folder" size="sm" />
                  新建文件夹
                </q-item-label>
              </q-item-section>
            </q-item>

            <q-item clickable v-close-popup @click="$bus.emit('openFilesUploader')">
              <q-item-section>
                <q-item-label>
                  <q-icon name="upload_file" size="sm" />
                  上传文件
                </q-item-label>
              </q-item-section>
            </q-item>

            <q-item clickable v-close-popup @click="$bus.emit('openFoldersUploader')">
              <q-item-section>
                <q-item-label>
                  <q-icon name="folder" size="sm" />
                  上传文件夹
                </q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </q-menu>
      </q-btn>

      <q-btn class="q-mb-sm" @click="gotoFiles" color="blue" icon="folder_copy" label="文件" stack />
      <q-btn v-if="mainStore.config && mainStore.config.emailRouting !== false" class="q-mb-sm" @click="gotoEmail" color="blue" icon="email" label="邮件" stack />

      <q-btn class="q-mb-sm q-mt-auto q-mb-0" @click="$refs.changePassword.open()" color="secondary" icon="key"
             label="修改密码"
             stack />
      <q-btn class="q-mb-sm" @click="openInfo" color="secondary" icon="question_mark"
             label="信息"
             stack />
    </div>
  </div>

  <q-dialog v-model="infoPopup" persistent no-route-dismiss>
    <q-card style="min-width: 320px; max-width: 90vw">
      <q-card-section>
        <div class="text-h6">关于 MyFile 网盘</div>
      </q-card-section>

      <q-card-section class="q-pt-none">
        <div class="q-mb-sm">
          版本：<b>{{ mainStore.version }}</b>
        </div>
        <div v-if="updateAvailable" class="q-mb-sm text-orange">
          有新版本 <b>{{ latestVersion }}</b>，
          <a href="https://r2explorer.com/getting-started/updating-your-project/" target="_blank">查看更新方法</a>
        </div>
        <div class="q-mb-sm">
          当前账号：<b>{{ accountName || "未登录" }}</b>
          <span class="text-grey-7">（{{ authTypeLabel }}）</span>
        </div>
        <div class="q-mb-sm row items-center no-wrap">
          <span class="q-mr-xs">已用空间：</span>
          <b v-if="!storageLoading && !storageError">{{ storageLabel }}</b>
          <span v-else>{{ storageLabel }}</span>
          <q-spinner v-if="storageLoading" size="16px" class="q-ml-sm" />
        </div>
        <div class="text-caption text-grey-7">数据存储在你的 Cloudflare R2 账号中。</div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn flat label="关闭" color="primary" v-close-popup />
      </q-card-actions>
    </q-card>
  </q-dialog>

  <create-folder ref="createFolder" />
  <create-file ref="createFile" />
  <change-password ref="changePassword" />
</template>

<script>
import CreateFile from "components/files/CreateFile.vue";
import ChangePassword, { DEFAULT_PASSWORD } from "components/main/ChangePassword.vue";
import CreateFolder from "components/files/CreateFolder.vue";
import { apiHandler, bytesToSize } from "src/appUtils";
import { useMainStore } from "stores/main-store";
import { defineComponent } from "vue";

export default defineComponent({
	name: "LeftSidebar",
	data: () => ({
		infoPopup: false,
		updateAvailable: false,
		latestVersion: "",
		storageSize: null,
		storageCount: 0,
		storageLoading: false,
		storageError: false,
	}),
	components: { CreateFolder, CreateFile, ChangePassword },
	methods: {
		// 仍使用默认密码登录时，强制弹出修改密码（不可取消）
		checkDefaultPassword: function () {
			const token =
				sessionStorage.getItem("r2_explorer_session_token") ||
				localStorage.getItem("r2_explorer_session_token");
			if (!token) {
				return;
			}
			try {
				const decoded = atob(token);
				const separator = decoded.indexOf(":");
				if (separator === -1) {
					return;
				}
				if (decoded.slice(separator + 1) === DEFAULT_PASSWORD) {
					this.$refs.changePassword.open(true);
				}
			} catch {
				// token 解码失败时忽略，不影响正常登录
			}
		},
		openInfo: function () {
			this.infoPopup = true;
			this.loadStorage();
		},
		// R2 没有直接返回桶大小的接口，遍历对象累加 size 得到已用空间
		loadStorage: async function () {
			if (!this.selectedBucket) {
				return;
			}
			this.storageLoading = true;
			this.storageError = false;
			try {
				let size = 0;
				let count = 0;
				let cursor = null;
				do {
					const response = await apiHandler.listObjects(
						this.selectedBucket,
						"",
						"",
						cursor,
					);
					for (const object of response.data.objects || []) {
						// 过滤系统内部数据（分享链接、邮件等）与目录占位对象
						if (
							object.key.startsWith(".r2-explorer/") ||
							object.key.endsWith("/")
						) {
							continue;
						}
						size += object.size || 0;
						count += 1;
					}
					cursor = response.data.truncated ? response.data.cursor : null;
				} while (cursor);

				this.storageSize = size;
				this.storageCount = count;
			} catch (err) {
				console.warn("无法获取空间占用", err);
				this.storageError = true;
			}
			this.storageLoading = false;
		},
		gotoEmail: function () {
			if (this.selectedApp !== "email") this.changeApp("email");
		},
		gotoFiles: function () {
			if (this.selectedApp !== "files") this.changeApp("files");
		},
		changeApp: function (app) {
			this.$router.push({
				name: `${app}-home`,
				params: { bucket: this.selectedBucket },
			});
		},
		isUpdateAvailable: (currentVersion, latestVersion) => {
			// Split versions into parts and convert to numbers
			const current = currentVersion.split(".").map(Number);
			const latest = latestVersion.split(".").map(Number);

			// Compare major version
			if (latest[0] > current[0]) return true;
			if (latest[0] < current[0]) return false;

			// Compare minor version
			if (latest[1] > current[1]) return true;
			if (latest[1] < current[1]) return false;

			// Compare patch version
			if (latest[2] > current[2]) return true;

			return false;
		},
	},
	computed: {
		accountName: function () {
			const auth = this.mainStore.auth || {};
			return auth.username || auth.email || "";
		},
		authTypeLabel: function () {
			const type = (this.mainStore.auth || {}).type;
			if (type === "basic") {
				return "基本认证";
			}
			if (type === "cloudflare-access") {
				return "Cloudflare Access";
			}
			return type || "未认证";
		},
		storageLabel: function () {
			if (this.storageLoading) {
				return "统计中...";
			}
			if (this.storageError) {
				return "获取失败";
			}
			if (this.storageSize === null) {
				return "—";
			}
			return `${bytesToSize(this.storageSize)}（${this.storageCount} 个文件）`;
		},
		selectedBucket: function () {
			return this.$route.params.bucket;
		},
		selectedApp: function () {
			return this.$route.name?.split("-")[0] || "files";
		},
	},
	async mounted() {
		this.checkDefaultPassword();

		try {
			const resp = await fetch(
				"https://api.github.com/repos/G4brym/R2-Explorer/releases/latest",
			);
			if (!resp.ok) {
				console.log("Unable to retrieve latest r2-explorer updates :(");
				console.log(
					"Manually check them here: https://github.com/G4brym/R2-Explorer/releases",
				);
			} else {
				const parsed = await resp.json();
				const latestVersion = parsed.tag_name.replace("v", "");
				if (this.isUpdateAvailable(this.mainStore.version, latestVersion)) {
					this.latestVersion = latestVersion;
					this.updateAvailable = true;
				}
			}
		} catch {
			// 版本检查失败不影响使用
		}
	},
	setup() {
		const mainStore = useMainStore();

		return {
			mainStore,
		};
	},
});
</script>

<style scoped>
.q-btn {
  max-width: 100%;
  padding: 4px;
}
</style>
