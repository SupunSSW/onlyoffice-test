<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";

type FileMeta = {
  id: string;
  name: string;
  ext: "docx" | "xlsx";
  createdAt: string;
  updatedAt: string;
};

const router = useRouter();
const files = ref<FileMeta[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);

function authHeaders(extra: Record<string, string> = {}) {
  return { Authorization: `Bearer ${localStorage.getItem("authToken")}`, ...extra };
}

async function loadFiles() {
  loading.value = true;
  error.value = null;
  try {
    const res = await fetch("/api/files", { headers: authHeaders() });
    files.value = await res.json();
  } catch (e: any) {
    error.value = e?.message ?? "Failed to load files";
  } finally {
    loading.value = false;
  }
}

async function create(type: "word" | "cell" | "slide" | "pdf") {
  const res = await fetch("/api/files", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ type }),
  });
  const data = await res.json();
  router.push(`/editor/${data.id}`);
}

function openFile(id: string) {
  router.push(`/editor/${id}`);
}

function signFile(id: string) {
  router.push(`/sign/${id}`);
}

function logout() {
  localStorage.removeItem("authToken");
  router.push("/login");
}

onMounted(loadFiles);
</script>

<template>
  <div style="padding:16px; display:flex; gap:12px; flex-direction:column;">
    <div style="display:flex; gap:8px;">
      <button @click="create('word')">New Word</button>
      <button @click="create('cell')">New Excel</button>
      <button @click="create('pdf')">New PDF</button>
      <button @click="create('slide')">New Presentation</button>
      <button @click="loadFiles">Refresh</button>
      <button @click="logout" style="margin-left:auto;">Logout</button>
    </div>

    <div v-if="loading">Loading…</div>
    <div v-else-if="error">{{ error }}</div>

    <div v-else>
      <div v-if="files.length === 0">No files yet.</div>

      <ul v-else>
        <li v-for="f in files" :key="f.id" style="margin:8px 0; display:flex; align-items:center; gap:8px;">
          <button @click="openFile(f.id)">Open</button>
          <button v-if="f.ext === 'pdf'" @click="signFile(f.id)" style="background:#e8f5e9; border:1px solid #a5d6a7; border-radius:4px; cursor:pointer; padding:4px 10px;">
            Sign
          </button>
          <span>
            {{ f.name }} ({{ f.ext }})
          </span>
        </li>
      </ul>
    </div>
  </div>
</template>
