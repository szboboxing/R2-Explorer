<template>
  <q-btn dense flat round icon="menu" @click="$emit('toggle')" />

  <q-toolbar-title style="overflow: unset" class="text-bold">
    <q-avatar>
      <img src="/logo-white.svg">
    </q-avatar>
    R2-Explorer
  </q-toolbar-title>
  <q-space />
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
import { useMainStore } from "stores/main-store";
import { defineComponent } from "vue";

export default defineComponent({
	name: "TopBar",
	emits: ["toggle"],
	components: { BucketPicker },
	computed: {
		// 当前登录账号（Basic 认证为 username，Cloudflare Access 为 email）
		accountName: function () {
			const auth = this.mainStore.auth || {};
			return auth.username || auth.email || "";
		},
	},
	setup() {
		const mainStore = useMainStore();
		return { mainStore };
	},
});
</script>
