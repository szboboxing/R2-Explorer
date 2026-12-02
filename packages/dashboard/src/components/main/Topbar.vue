<template>
  <q-btn dense flat round icon="menu" @click="$emit('toggle')" />

  <q-toolbar-title style="overflow: unset" class="text-bold">
    <q-avatar>
      <img src="/logo-white.svg">
    </q-avatar>
    R2-Explorer
  </q-toolbar-title>
  <q-space />
  <q-btn dense flat round :icon="themeIcon">
    <q-menu>
      <q-list style="min-width: 150px">
        <q-item clickable v-close-popup :active="theme === 'auto'" @click="setTheme('auto')">
          <q-item-section avatar>
            <q-icon name="brightness_auto" />
          </q-item-section>
          <q-item-section>跟随系统</q-item-section>
        </q-item>
        <q-item clickable v-close-popup :active="theme === 'light'" @click="setTheme('light')">
          <q-item-section avatar>
            <q-icon name="light_mode" />
          </q-item-section>
          <q-item-section>明亮</q-item-section>
        </q-item>
        <q-item clickable v-close-popup :active="theme === 'dark'" @click="setTheme('dark')">
          <q-item-section avatar>
            <q-icon name="dark_mode" />
          </q-item-section>
          <q-item-section>昏暗</q-item-section>
        </q-item>
      </q-list>
    </q-menu>
  </q-btn>
  <div v-if="accountName" class="row items-center no-wrap q-mr-xs account-chip" style="cursor: pointer">
    <q-icon name="account_circle" size="22px" />
    <span class="text-caption q-ml-xs gt-xs ellipsis" style="max-width: 140px">{{ accountName }}</span>
    <q-menu>
      <q-list style="min-width: 190px">
        <q-item-label header>当前账号：{{ accountName }}</q-item-label>
        <q-item clickable v-close-popup @click="relogin">
          <q-item-section avatar>
            <q-icon name="refresh" />
          </q-item-section>
          <q-item-section>
            <q-item-label>重新登录</q-item-label>
            <q-item-label caption>刷新页面并重新输入密码</q-item-label>
          </q-item-section>
        </q-item>
        <q-separator />
        <q-item clickable v-close-popup @click="logout">
          <q-item-section avatar>
            <q-icon name="logout" color="negative" />
          </q-item-section>
          <q-item-section class="text-negative">退出账号</q-item-section>
        </q-item>
      </q-list>
    </q-menu>
  </div>
  <div v-if="mainStore.buckets.length > 1">
    <bucket-picker/>
  </div>
</template>

<script>
import BucketPicker from "components/main/BucketPicker.vue";
import { api } from "boot/axios";
import { useQuasar } from "quasar";
import { useAuthStore } from "stores/auth-store";
import { useMainStore } from "stores/main-store";
import { defineComponent } from "vue";

// 与 App.vue 中启动时读取的主题存储 key 保持一致
const THEME_KEY = "myfile_theme";
const SESSION_KEY = "r2_explorer_session_token";

function readTheme() {
	const saved = localStorage.getItem(THEME_KEY);
	return saved === "light" || saved === "dark" ? saved : "auto";
}

export default defineComponent({
	name: "TopBar",
	emits: ["toggle"],
	components: { BucketPicker },
	data: () => ({
		theme: readTheme(),
	}),
	computed: {
		// 当前登录账号（Basic 认证为 username，Cloudflare Access 为 email）
		accountName: function () {
			const auth = this.mainStore.auth || {};
			return auth.username || auth.email || "";
		},
		themeIcon: function () {
			if (this.theme === "light") {
				return "light_mode";
			}
			if (this.theme === "dark") {
				return "dark_mode";
			}
			return "brightness_auto";
		},
	},
	methods: {
		setTheme: function (mode) {
			this.theme = mode;
			localStorage.setItem(THEME_KEY, mode);
			this.q.dark.set(mode === "auto" ? "auto" : mode === "dark");
		},
		logout: async function () {
			await this.authStore.LogOut(this.$router);
			delete api.defaults.headers.common.Authorization;
			this.q.notify({ message: "已退出登录", type: "positive", timeout: 3000 });
		},
		// 重新登录：清掉登录状态后刷新整页，重新回到登录页输入密码
		relogin: function () {
			localStorage.removeItem(SESSION_KEY);
			sessionStorage.removeItem(SESSION_KEY);
			delete api.defaults.headers.common.Authorization;
			window.location.reload();
		},
	},
	setup() {
		const mainStore = useMainStore();
		return { mainStore, authStore: useAuthStore(), q: useQuasar() };
	},
});
</script>
