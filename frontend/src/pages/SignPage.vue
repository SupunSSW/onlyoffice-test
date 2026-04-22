<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { PDFDocument } from "pdf-lib";

const route = useRoute();
const router = useRouter();
const id = computed(() => route.params.id as string);

const fileName = ref("");
const fileExt = ref("");
const transfervermerk = ref("");
const status = ref("");
const signing = ref(false);
const certInfo = ref<Record<string, string> | null>(null);
const certError = ref("");

function getToken() {
  return localStorage.getItem("authToken") || "";
}

function authHeaders(extra: Record<string, string> = {}) {
  return { Authorization: `Bearer ${getToken()}`, ...extra };
}

async function loadFileInfo() {
  const res = await fetch(`/api/files/${encodeURIComponent(id.value)}`, {
    headers: authHeaders(),
  });
  if (res.ok) {
    const meta = await res.json();
    fileName.value = meta.name;
    fileExt.value = meta.ext;
  }
}

async function loadCertInfo() {
  try {
    const res = await fetch("/api/cert-info", { headers: authHeaders() });
    if (res.ok) {
      certInfo.value = await res.json();
    } else {
      const data = await res.json();
      certError.value = data.error || "Failed to load certificate info";
    }
  } catch {
    certError.value = "Failed to connect to server";
  }
}

function handleFileUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    transfervermerk.value = e.target?.result as string;
  };
  reader.readAsText(file);
}

async function embedAndSign() {
  if (!transfervermerk.value.trim()) {
    status.value = "Error: Transfervermerk is empty.";
    return;
  }

  signing.value = true;
  status.value = "Downloading file from server...";

  try {
    const pdfResponse = await fetch(
      `/api/files/${encodeURIComponent(id.value)}/download`,
      { headers: authHeaders() },
    );
    if (!pdfResponse.ok) throw new Error(`Download failed: ${pdfResponse.status}`);
    const pdfBytes = new Uint8Array(await pdfResponse.arrayBuffer());

    status.value = "Embedding Transfervermerk into PDF...";
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const encoder = new TextEncoder();
    const attachmentBytes = encoder.encode(transfervermerk.value);
    await pdfDoc.attach(attachmentBytes, "transfervermerk.txt", {
      mimeType: "text/plain",
      description: "Transfervermerk",
    });
    const modifiedPdf = await pdfDoc.save();

    status.value = "Signing PDF with certificate...";
    const formData = new FormData();
    formData.append(
      "pdf_file",
      new Blob([modifiedPdf.buffer as ArrayBuffer], { type: "application/pdf" }),
      fileName.value,
    );
    formData.append("original_filename", fileName.value);

    const signResponse = await fetch("/api/sign-document", {
      method: "POST",
      headers: { Authorization: `Bearer ${getToken()}` },
      body: formData,
    });

    if (!signResponse.ok) {
      const err = await signResponse.json();
      throw new Error(err.error || `Server error: ${signResponse.status}`);
    }

    const blob = await signResponse.blob();
    const downloadName =
      signResponse.headers.get("X-Download-Filename") || "signed_document.pdf";
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    status.value = `Signed PDF downloaded as "${downloadName}"`;
  } catch (err: any) {
    status.value = `Error: ${err.message}`;
  } finally {
    signing.value = false;
  }
}

onMounted(() => {
  loadFileInfo();
  loadCertInfo();
  transfervermerk.value = DEFAULT_TRANSFERVERMERK;
});

const DEFAULT_TRANSFERVERMERK = `ERSTELLERINFORMATIONEN
----------------------------------
Organisation: nolas
Ersteller: Max Mustermann
Abteilung: Digitale Archivierung
Erstellt am: ${new Date().toLocaleDateString("de-DE")}
Verfahrens-ID: ${crypto.randomUUID()}

TRANSFERATTRIBUTE
------------------------------
Ersteller des Transfervermerks: Tester
Name der Datei: <wird automatisch eingefügt>
Dokumenten-Typ: Testdokument
Titel des Dokuments: TEST
Anzahl der Seiten (Scan): 1
Datum der Digitalisierung (Scan): ${new Date().toLocaleString("de-DE")}
Datum der Prüfung: ${new Date().toLocaleDateString("de-DE")}
------------------------------
ERKLÄRUNG
Das Originaldokument wurde gemäß den Anforderungen der TR-RESISCAN
digitalisiert. Die Digitalisierung erfolgte durch geschultes Personal unter Einhaltung
der geltenden organisatorischen und technischen Richtlinien.

Die Übereinstimmung des digitalen Abbilds mit dem Papieroriginal wurde visuell geprüft.
Nach erfolgreicher Qualitätssicherung wurde das Originaldokument ordnungsgemäß vernichtet.

Dieser Transfervermerk wurde revisionssicher erstellt und archiviert.
`;
</script>

<template>
  <div class="sign-page">
    <header class="toolbar">
      <button class="btn btn-secondary" @click="router.push('/')">Back</button>
      <h2>Sign Document: {{ fileName || id }}</h2>
    </header>

    <div class="content">
      <div class="panel panel-left">
        <h3>Transfervermerk</h3>
        <!-- <div class="upload-row">
          <label class="btn btn-secondary btn-sm" for="tvUpload">
            Upload .txt
          </label>
          <input
            id="tvUpload"
            type="file"
            accept=".txt"
            style="display: none"
            @change="handleFileUpload"
          />
        </div> -->
        <textarea
          v-model="transfervermerk"
          class="tv-textarea"
          placeholder="Enter Transfervermerk text or upload a .txt file"
        />
      </div>

      <div class="panel panel-right">
        <h3>Certificate Info</h3>
        <div v-if="certError" class="error-text">{{ certError }}</div>
        <div v-else-if="certInfo" class="cert-grid">
          <template v-for="(value, key) in certInfo" :key="key">
            <div class="cert-label">{{ formatLabel(key as string) }}</div>
            <div class="cert-value">{{ value }}</div>
          </template>
        </div>
        <div v-else class="loading-text">Loading certificate...</div>

        <div class="sign-section">
          <button
            class="btn btn-primary btn-lg"
            :disabled="signing || !transfervermerk.trim() || fileExt !== 'pdf'"
            @click="embedAndSign"
          >
            {{ signing ? "Signing..." : "Embed Transfervermerk & Sign PDF" }}
          </button>
          <p v-if="fileExt && fileExt !== 'pdf'" class="error-text">
            Only PDF files can be signed.
          </p>
        </div>
      </div>
    </div>

    <div v-if="status" class="status-bar" :class="{ error: status.startsWith('Error') }">
      {{ status }}
    </div>
  </div>
</template>

<script lang="ts">
function formatLabel(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
</script>

<style scoped>
.sign-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f5f5f5;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  background: #fff;
  border-bottom: 1px solid #ddd;
}

.toolbar h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
}

.content {
  flex: 1;
  display: flex;
  gap: 16px;
  padding: 16px;
  overflow: hidden;
}

.panel {
  background: #fff;
  border-radius: 8px;
  padding: 16px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel h3 {
  margin: 0;
  font-size: 15px;
  color: #333;
}

.panel-left {
  flex: 2;
}

.panel-right {
  flex: 1;
  min-width: 280px;
}

.upload-row {
  display: flex;
  gap: 8px;
}

.tv-textarea {
  flex: 1;
  resize: none;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-family: "Courier New", monospace;
  font-size: 13px;
  line-height: 1.5;
  min-height: 200px;
}

.tv-textarea:focus {
  outline: none;
  border-color: #4a90d9;
}

.cert-grid {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  font-size: 13px;
}

.cert-label {
  font-weight: 600;
  color: #555;
  white-space: nowrap;
}

.cert-value {
  color: #222;
  word-break: break-all;
}

.sign-section {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn {
  padding: 8px 16px;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.15s;
}

.btn-sm {
  padding: 6px 12px;
  font-size: 12px;
}

.btn-lg {
  padding: 12px 20px;
  font-size: 14px;
}

.btn-secondary {
  background: #e8e8e8;
  color: #333;
}

.btn-secondary:hover {
  background: #d4d4d4;
}

.btn-primary {
  background: #4a90d9;
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  background: #357abd;
}

.btn-primary:disabled {
  background: #a0c4e8;
  cursor: not-allowed;
}

.status-bar {
  padding: 10px 16px;
  background: #e8f5e9;
  color: #2e7d32;
  font-size: 13px;
  border-top: 1px solid #c8e6c9;
}

.status-bar.error {
  background: #ffebee;
  color: #c62828;
  border-top-color: #ffcdd2;
}

.error-text {
  color: #c62828;
  font-size: 13px;
}

.loading-text {
  color: #888;
  font-size: 13px;
}
</style>
