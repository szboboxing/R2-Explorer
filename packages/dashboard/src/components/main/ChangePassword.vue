<template>
  <q-dialog v-model="dialog" persistent>
    <q-card style="min-width: 360px; max-width: 92vw">
      <q-card-section class="row items-center no-wrap">
        <q-icon name="key" size="24px" class="q-mr-sm" />
        <div class="text-h6">{{ forced ? "首次登录：请修改默认密码" : "修改账号密码" }}</div>
      </q-card-section>

      <q-card-section v-if="forced" class="q-pt-none">
        <q-banner class="bg-orange-2 text-orange-10" rounded dense>
          <template v-slot:avatar>
            <q-icon name="warning" color="orange-10" />
          </template>
          检测到当前正在使用<b>默认密码</b>，存在安全风险。为保障数据安全，
          <b>必须修改密码后才能继续使用</b>（同时建议勾选下方 WebDAV 同步修改）。
        </q-banner>
      </q-card-section>

      <q-card-section class="q-pt-none q-gutter-sm">
        <div class="text-caption text-grey-8">
          账号密码保存在部署仓库的 Actions 变量
          <code>R2EXPLORER_CONFIG</code> 中，修改后会自动重新部署（约 2 分钟）生效；
          部署失败时旧密码仍然有效。
        </div>

        <q-input v-model="username" label="用户名" dense outlined :disable="loading" />
        <q-input
          v-model="currentPassword"
          label="当前密码"
          type="password"
          dense
          outlined
          autocomplete="current-password"
          :disable="loading"
        />
        <q-input
          v-model="newPassword"
          label="新密码（至少 6 位）"
          type="password"
          dense
          outlined
          autocomplete="new-password"
          :disable="loading"
        />
        <q-input
          v-model="confirmPassword"
          label="确认新密码"
          type="password"
          dense
          outlined
          autocomplete="new-password"
          :disable="loading"
        />

        <q-toggle
          v-model="alsoDav"
          label="同时修改 WebDAV 密码"
          :disable="loading"
        />
        <div class="text-caption text-grey-7">
          开启后会同步修改 dav/wrangler.toml 并重新部署 WebDAV（约 2 分钟），
          手机/电脑上的 DAV 客户端需要更新为新密码。
        </div>

        <q-input
          v-model="githubToken"
          label="GitHub 令牌"
          type="password"
          dense
          outlined
          :disable="loading"
          :hint="hasSavedToken ? '已保存到本机浏览器，可留空沿用' : '需要 repo 与 workflow 权限，仅保存在本机浏览器'"
        >
          <template v-slot:append>
            <q-icon name="help_outline" size="18px">
              <q-tooltip>
                在 GitHub 生成 Personal Access Token，勾选 repo、workflow
              </q-tooltip>
            </q-icon>
          </template>
        </q-input>
        <a
          v-if="!hasSavedToken"
          href="https://github.com/settings/tokens/new?scopes=repo,workflow&description=MyFile"
          target="_blank"
          class="text-caption"
        >点这里生成令牌（勾选 repo 与 workflow）</a>

        <div v-if="progress" class="text-caption text-primary">{{ progress }}</div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn v-if="!forced" flat label="取消" color="primary" :disable="loading" v-close-popup />
        <q-btn flat label="确认修改" color="orange" :loading="loading" @click="submit" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script>
import { useQuasar } from "quasar";
import { useMainStore } from "stores/main-store";
import { useAuthStore } from "stores/auth-store";
import { defineComponent } from "vue";

const REPO = "szboboxing/R2-Explorer";
const CONFIG_VARIABLE = "R2EXPLORER_CONFIG";
const WORKFLOW = "deploy.yml";
const TOKEN_KEY = "myfile_github_token";
// 出厂默认密码；用它登录时会被强制要求修改（LeftSidebar 中检测）
export const DEFAULT_PASSWORD = "admin123321";

export default defineComponent({
	name: "ChangePassword",
	data: () => ({
		dialog: false,
		loading: false,
		progress: "",
		username: "",
		currentPassword: "",
		newPassword: "",
		confirmPassword: "",
		githubToken: "",
		hasSavedToken: false,
		alsoDav: false,
		forced: false,
	}),
	methods: {
		open: function (force = false) {
			this.forced = force;
			this.username = this.mainStore.auth?.username || "";
			this.currentPassword = force ? DEFAULT_PASSWORD : "";
			this.newPassword = "";
			this.confirmPassword = "";
			this.progress = "";
			this.alsoDav = force;
			this.githubToken = localStorage.getItem(TOKEN_KEY) || "";
			this.hasSavedToken = !!this.githubToken;
			this.dialog = true;
		},
		notify: function (message, type = "negative", timeout = 4000) {
			this.q.notify({ group: false, type, message, timeout });
		},
		gh: async function (token, method, path, body) {
			const response = await fetch(`https://api.github.com${path}`, {
				method,
				headers: {
					Authorization: `Bearer ${token}`,
					Accept: "application/vnd.github+json",
					"Content-Type": "application/json",
					"X-GitHub-Api-Version": "2022-11-28",
				},
				body: body ? JSON.stringify(body) : undefined,
			});
			if (!response.ok) {
				let message = `GitHub 接口返回 ${response.status}`;
				try {
					const data = await response.json();
					if (data.message) {
						message += `: ${data.message}`;
					}
				} catch {
					// 忽略非 JSON 响应
				}
				throw new Error(message);
			}
			if (response.status === 204) {
				return null;
			}
			return await response.json();
		},
		submit: async function () {
			const username = (this.username || "").trim();
			const token = (this.githubToken || "").trim();

			if (!username) {
				return this.notify("请填写用户名");
			}
			if (!this.currentPassword) {
				return this.notify("请填写当前密码");
			}
			if ((this.newPassword || "").length < 6) {
				return this.notify("新密码至少 6 位");
			}
			if (this.newPassword !== this.confirmPassword) {
				return this.notify("两次输入的新密码不一致");
			}
			if (this.newPassword === this.currentPassword) {
				return this.notify("新密码不能与当前密码相同");
			}
			if (this.newPassword === DEFAULT_PASSWORD) {
				return this.notify("不能继续使用默认密码，请设置一个新密码");
			}
			if (!token) {
				return this.notify("请填写 GitHub 令牌");
			}

			this.loading = true;
			this.progress = "正在校验当前密码...";

			try {
				// 1. 用旧密码调用接口确认身份
				let oldBasic;
				try {
					oldBasic = btoa(`${username}:${this.currentPassword}`);
				} catch {
					oldBasic = btoa(
						unescape(
							encodeURIComponent(`${username}:${this.currentPassword}`),
						),
					);
				}
				const check = await fetch(
					`${window.location.origin}/api/server/config`,
					{
						headers: { Authorization: `Basic ${oldBasic}` },
						cache: "no-store",
					},
				);
				if (!check.ok) {
					throw new Error("当前密码不正确");
				}

				// 2. 读取并更新仓库变量
				this.progress = "正在更新密码配置...";
				const variable = await this.gh(
					token,
					"GET",
					`/repos/${REPO}/actions/variables/${CONFIG_VARIABLE}`,
				);
				let config;
				try {
					config = JSON.parse(variable.value);
				} catch {
					throw new Error("配置变量格式无法解析，请手动修改");
				}

				if (Array.isArray(config.basicAuth)) {
					const entry = config.basicAuth.find(
						(item) => item.username === username,
					);
					if (!entry) {
						throw new Error("配置中未找到该账号");
					}
					entry.username = username;
					entry.password = this.newPassword;
				} else if (config.basicAuth) {
					config.basicAuth.username = username;
					config.basicAuth.password = this.newPassword;
				} else {
					config.basicAuth = { username, password: this.newPassword };
				}

				await this.gh(
					token,
					"PATCH",
					`/repos/${REPO}/actions/variables/${CONFIG_VARIABLE}`,
					{ name: CONFIG_VARIABLE, value: JSON.stringify(config) },
				);
				localStorage.setItem(TOKEN_KEY, token);
				this.hasSavedToken = true;

				// 3. 同步 WebDAV 配置（可选）并触发部署
				const startedAt = Date.now() - 5000;
				if (this.alsoDav) {
					this.progress = "正在更新 WebDAV 配置...";
					await this.updateDavCredentials(token, username, this.newPassword);
					this.progress = "已提交，等待页面与 WebDAV 重新部署...";
				} else {
					this.progress = "已保存新密码，正在重新部署...";
					await this.gh(
						token,
						"POST",
						`/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
						{ ref: "main" },
					);
				}

				const failure = await this.waitForDeploys(
					token,
					startedAt,
					this.alsoDav ? 2 : 1,
				);
				if (failure) {
					throw new Error(`部署未成功（${failure}），请查看 Actions 日志`);
				}

				this.progress = "部署完成，正在校验新密码...";
				const verified = await this.verifyNewPassword(
					username,
					this.newPassword,
				);
				if (!verified) {
					throw new Error(
						"部署已完成，但新密码校验失败，请检查 Actions 日志并稍后用新密码登录",
					);
				}

				this.progress = "密码已生效，正在退出登录...";
				this.notify("密码已修改，请用新密码重新登录", "positive", 6000);
				this.dialog = false;
				this.loading = false;
				await this.authStore.LogOut(this.$router);
				return;
			} catch (err) {
				this.notify(`修改失败：${err.message || err}`, "negative", 8000);
			}

			this.loading = false;
			this.progress = "";
		},
		// 部署完成后用新密码请求一次接口，确认密码已生效（CDN 生效可能延迟）
		verifyNewPassword: async function (username, password) {
			let basic;
			try {
				basic = btoa(`${username}:${password}`);
			} catch {
				basic = btoa(unescape(encodeURIComponent(`${username}:${password}`)));
			}
			for (let i = 0; i < 6; i++) {
				try {
					const response = await fetch(
						`${window.location.origin}/api/server/config`,
						{
							headers: { Authorization: `Basic ${basic}` },
							cache: "no-store",
						},
					);
					if (response.ok) {
						return true;
					}
				} catch {
					// 网络抖动，继续重试
				}
				await new Promise((resolve) => setTimeout(resolve, 5000));
			}
			return false;
		},
		// 把新账号密码写入 dav/wrangler.toml；提交到 main 会自动触发两个部署
		updateDavCredentials: async function (token, username, password) {
			const path = "dav/wrangler.toml";
			const info = await this.gh(
				token,
				"GET",
				`/repos/${REPO}/contents/${path}?ref=main`,
			);
			const text = this.decodeBase64(info.content);
			const escapeToml = (value) =>
				String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');

			const updated = text
				.replace(/^USERNAME\s*=\s*".*"\s*$/m, () => `USERNAME = "${escapeToml(username)}"`)
				.replace(/^PASSWORD\s*=\s*".*"\s*$/m, () => `PASSWORD = "${escapeToml(password)}"`);

			if (updated === text) {
				throw new Error("dav/wrangler.toml 中未找到账号密码配置");
			}

			await this.gh(token, "PUT", `/repos/${REPO}/contents/${path}`, {
				message: "chore(dav): sync WebDAV credentials from dashboard",
				content: this.encodeBase64(updated),
				sha: info.sha,
				branch: "main",
			});
		},
		decodeBase64: function (value) {
			const binary = atob((value || "").replace(/\s/g, ""));
			const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
			return new TextDecoder().decode(bytes);
		},
		encodeBase64: function (text) {
			const bytes = new TextEncoder().encode(text);
			let binary = "";
			for (const byte of bytes) {
				binary += String.fromCharCode(byte);
			}
			return btoa(binary);
		},
		// 等待本次提交/派发的部署全部完成，返回失败描述（全部成功返回 null）
		waitForDeploys: async function (token, since, expected) {
			const deadline = Date.now() + 8 * 60 * 1000;
			while (Date.now() < deadline) {
				const data = await this.gh(
					token,
					"GET",
					`/repos/${REPO}/actions/runs?per_page=30&branch=main`,
				);
				const runs = (data.workflow_runs || []).filter(
					(item) =>
						["Deploy", "Deploy WebDAV"].includes(item.name) &&
						new Date(item.created_at).getTime() >= since,
				);

				if (runs.length >= expected && runs.every((item) => item.status === "completed")) {
					const failed = runs.find((item) => item.conclusion !== "success");
					return failed ? `${failed.name === "Deploy WebDAV" ? "WebDAV 部署" : "网盘部署"}：${failed.conclusion}` : null;
				}

				const done = runs.filter((item) => item.status === "completed").length;
				this.progress = runs.length
					? `正在重新部署...（${done}/${runs.length} 完成）`
					: "正在等待部署任务创建...";
				await new Promise((resolve) => setTimeout(resolve, 8000));
			}
			return "等待超时";
		},
	},
	setup() {
		return {
			mainStore: useMainStore(),
			authStore: useAuthStore(),
			q: useQuasar(),
		};
	},
});
</script>
