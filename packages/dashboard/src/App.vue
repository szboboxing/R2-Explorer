<template>
  <router-view />
</template>

<script>
import { useQuasar } from "quasar";
import { defineComponent } from "vue";

// 启动时恢复上次选择的外观（key 与 Topbar.vue 一致）
const THEME_KEY = "myfile_theme";

export default defineComponent({
	name: "App",
	setup() {
		const q = useQuasar();
		const saved = localStorage.getItem(THEME_KEY);
		if (saved === "dark") {
			q.dark.set(true);
		} else if (saved === "light") {
			q.dark.set(false);
		} else {
			q.dark.set("auto");
		}
	},
});
</script>
