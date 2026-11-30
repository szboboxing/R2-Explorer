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
  <div v-if="accountName" class="row items-center no-wrap q-mr-xs">
    <q-icon name="account_circle" size="22px">
      <q-tooltip>当前登录账号：{{ accountName }}</q-tooltip>
    </q-icon>
    <span class="text-caption q-ml-xs gt-xs ellipsis" style="max-width: 140px">{{ accountName }}</span>
  </div>
  <div v-if="mainStore.buckets.length > 1">
    <bucket-picker/>
  </div>
</template>

<script>
import BucketPicker from "components/main/BucketPicker.vue";
import { useQuasar } from "quasar";
import { useMainStore } from "stores/main-store";
import { defineComponent } from "vue";

// 与 App.vue 中启动时读取的主题存储 key 保持一致
const THEME_KEY = "myfile_theme";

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
	},
	setup() {
		const mainStore = useMainStore();
		return { mainStore, q: useQuasar() };
	},
});
</script>
