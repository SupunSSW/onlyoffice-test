<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();
const id = computed(() => route.params.id as string);
const fileName = ref<string>("");

function getToken() {
  return localStorage.getItem("authToken") || "";
}

function close() {
  router.push("/");
}

async function rename() {
  const newName = prompt("New file name", fileName.value);
  if (!newName) return;

  const res = await fetch(`/api/files/${encodeURIComponent(id.value)}/rename`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
    body: JSON.stringify({ name: newName }),
  });

  if (!res.ok) throw new Error(`Rename failed: ${res.status}`);

  fileName.value = newName;
  window.location.reload();
}

// postMessage handler - sends token to iframe
function onMessage(event: MessageEvent) {
  if (event.origin !== window.location.origin) return;

  if (event.data?.type === "REQUEST_BEARER_TOKEN") {
    event.source?.postMessage(
      { type: "BEARER_TOKEN", token: getToken() },
      { targetOrigin: event.origin },
    );
  }
}

onBeforeUnmount(() => {
  window.removeEventListener("message", onMessage);
});

onMounted(async () => {
  window.addEventListener("message", onMessage);
  const res = await fetch(`/api/files/${encodeURIComponent(id.value)}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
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
