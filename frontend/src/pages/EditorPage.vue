<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();
const id = computed(() => route.params.id as string);
const fileName = ref<string>("");

function close() {
  router.push("/");
}

async function rename() {
  const newName = prompt("New file name", fileName.value);
  if (!newName) return;

  const res = await fetch(`/api/files/${encodeURIComponent(id.value)}/rename`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: newName }),
  });

  if (!res.ok) throw new Error(`Rename failed: ${res.status}`);

  fileName.value = newName;
  window.location.reload();
}

onMounted(async () => {
  const res = await fetch(`/api/files/${encodeURIComponent(id.value)}`);
  if (res.ok) {
    const meta = await res.json();
    fileName.value = `${meta.name}`;
  } else {
    fileName.value = id.value;
  }
});

</script>

<template>
  <div style="height:100vh; display:flex; flex-direction:column;">
    <div style="padding:8px; border-bottom:1px solid #ddd; display:flex; gap:8px;">
      <button @click="close">Close</button>
      <div>Editing: {{ fileName || id }}</div>
      <button @click="rename" style="margin-left:auto;">Rename</button>
    </div>

    <iframe
      :src="`/onlyoffice/host?id=${encodeURIComponent(id)}`"
      style="flex:1; width:100%; border:none;"
      allowfullscreen
    />
  </div>
</template>
