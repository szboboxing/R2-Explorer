<template>
  <q-dialog v-model="dialog" persistent>
    <q-card style="min-width: 360px; max-width: 92vw">
      <q-card-section class="row items-center no-wrap">
        <q-icon name="key" size="24px" class="q-mr-sm" />
        <div class="text-h6">修改账号密码</div>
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
        <q-btn flat label="取消" color="primary" :disable="loading" v-close-popup />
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
	}),
	methods: {
		open: function () {
			this.username = this.mainStore.auth?.username || "";
			this.currentPassword = "";
			this.newPassword = "";
			this.confirmPassword = "";
			this.progress = "";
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

				// 3. 触发部署
				this.progress = "已保存新密码，正在重新部署...";
				const dispatchedAt = Date.now() - 5000;
				await this.gh(
					token,
					"POST",
					`/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
					{ ref: "main" },
				);

				const run = await this.waitForRun(token, dispatchedAt);
				if (!run) {
					throw new Error("未找到部署任务，请稍后在 Actions 页面确认");
				}

				const result = await this.pollRun(token, run.id);
				if (result !== "success") {
					throw new Error(`部署失败（${result || "超时"}），请查看 Actions 日志`);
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
		// 等待 workflow_dispatch 对应的 run 出现（GitHub 需要几秒创建）
		waitForRun: async function (token, since) {
			for (let i = 0; i < 10; i++) {
				const data = await this.gh(
					token,
					"GET",
					`/repos/${REPO}/actions/runs?event=workflow_dispatch&per_page=10&branch=main`,
				);
				const run = (data.workflow_runs || []).find(
					(item) => new Date(item.created_at).getTime() >= since,
				);
				if (run) {
					return run;
				}
				await new Promise((resolve) => setTimeout(resolve, 3000));
			}
			return null;
		},
		pollRun: async function (token, runId) {
			for (let i = 0; i < 40; i++) {
				const run = await this.gh(
					token,
					"GET",
					`/repos/${REPO}/actions/runs/${runId}`,
				);
				if (run.status === "completed") {
					return run.conclusion;
				}
				this.progress = `正在重新部署...（${run.status === "queued" ? "排队中" : "构建中"}）`;
				await new Promise((resolve) => setTimeout(resolve, 8000));
			}
			return null;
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
