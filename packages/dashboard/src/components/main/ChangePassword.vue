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
          修改后由服务端自动更新配置并重新部署（约 2 分钟生效）；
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
          开启后会同步修改 WebDAV 密码并立即生效，
          手机/电脑上的 DAV 客户端需要更新为新密码。
        </div>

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

// 改密由 WebDAV Worker 代理（它持有 GitHub 令牌），浏览器端不再需要令牌
const ENDPOINT = "https://dav.chinacn.eu.org/_admin/password";
// 出厂默认密码；用它登录时会被强制要求修改（LeftSidebar 中检测）
export const DEFAULT_PASSWORD = "admin123321";

function basicToken(username, password) {
	try {
		return btoa(`${username}:${password}`);
	} catch {
		return btoa(unescape(encodeURIComponent(`${username}:${password}`)));
	}
}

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
			this.dialog = true;
		},
		notify: function (message, type = "negative", timeout = 4000) {
			this.q.notify({ group: false, type, message, timeout });
		},
		submit: async function () {
			const username = (this.username || "").trim();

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

			this.loading = true;
			this.progress = "正在提交修改...";

			try {
				const response = await fetch(ENDPOINT, {
					method: "POST",
					headers: {
						Authorization: `Basic ${basicToken(username, this.currentPassword)}`,
						"Content-Type": "application/json",
					},
					body: JSON.stringify({
						username,
						currentPassword: this.currentPassword,
						newPassword: this.newPassword,
						alsoDav: this.alsoDav,
					}),
				});

				let data = {};
				try {
					data = await response.json();
				} catch {
					// 非 JSON 响应
				}

				if (!response.ok || data.ok !== true) {
					throw new Error(data.error || `服务器返回 ${response.status}`);
				}

				this.progress = "已提交，等待新密码生效（约 2 分钟）...";
				const verified = await this.verifyNewPassword(
					username,
					this.newPassword,
				);
				if (!verified) {
					throw new Error(
						"配置已更新，但新密码校验超时，请稍后用新密码登录确认",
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
			const basic = basicToken(username, password);
			const attempts = 30;

			for (let i = 0; i < attempts; i++) {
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

				this.progress = `等待生效中...（已等待 ${(i + 1) * 6} 秒）`;
				await new Promise((resolve) => setTimeout(resolve, 6000));
			}
			return false;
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
