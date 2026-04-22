import { Hono } from "hono";
import { z } from "zod";
import jwt from "jsonwebtoken";
import fs from "node:fs";
import path from "node:path";
import { serve } from "@hono/node-server";
import { PDFDocument } from "pdf-lib";
import { SignPdf } from "@signpdf/signpdf";
import { P12Signer } from "@signpdf/signer-p12";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import forge from "node-forge";

const app = new Hono<{ Variables: { user: any } }>();

const PORT = 3000;
const JWT_SECRET = "dev-secret";
const USER_JWT_SECRET = "user-dev-secret";

const SAVE_STATUSES = [2, 6]; // 2 - must save, 6 - force save

const BASE = path.join(process.cwd(), "files");
const STORE_DIR = path.join(BASE, "store");
const TEMPLATES_DIR = path.join(BASE, "templates");
fs.mkdirSync(STORE_DIR, { recursive: true });

const CERT_FILE = path.join(process.cwd(), "cert", "testcert.p12");
const CERT_PASSWORD = "nolas";

const FILE_TYPES = {
  DOCX: { extension: "docx", documentType: "word" },
  XLSX: { extension: "xlsx", documentType: "cell" },
  PPTX: { extension: "pptx", documentType: "slide" },
  PDF: { extension: "pdf", documentType: "pdf" },
} as const;

type FileTypeKey = keyof typeof FILE_TYPES;

type FileExtension = (typeof FILE_TYPES)[FileTypeKey]["extension"];

type DocumentType = (typeof FILE_TYPES)[FileTypeKey]["documentType"];

const documentTypeToExtension = Object.fromEntries(
  Object.values(FILE_TYPES).map((f) => [f.documentType, f.extension]),
) as Record<DocumentType, FileExtension>;

const extensionToDocumentType = Object.fromEntries(
  Object.values(FILE_TYPES).map((f) => [f.extension, f.documentType]),
) as Record<FileExtension, DocumentType>;

type FileMeta = {
  id: string;
  name: string;
  ext: FileExtension;
  createdAt: string;
  updatedAt: string;
};

const META_PATH = path.join(STORE_DIR, "meta.json");
const loadMeta = (): FileMeta[] => {
  if (!fs.existsSync(META_PATH)) return [];
  return JSON.parse(fs.readFileSync(META_PATH, "utf8"));
};
const saveMeta = (meta: FileMeta[]) =>
  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2));

const findFilePath = (
  id: string,
): { meta: FileMeta; filePath: string } | null => {
  const meta = loadMeta().find((m) => m.id === id);
  if (!meta) return null;
  const filePath = path.join(STORE_DIR, `${meta.id}.${meta.ext}`);
  if (!fs.existsSync(filePath)) return null;
  return { meta, filePath };
};

// User auth middleware (verify user JWT)
const userAuth = async (c: any, next: any) => {
  const authHeader = c.req.header("Authorization");
  const token = authHeader?.replace("Bearer ", "");
  if (!token) return c.json({ error: "Unauthorized" }, 401);

  try {
    const payload = jwt.verify(token, USER_JWT_SECRET);
    c.set("user", payload);
  } catch {
    return c.json({ error: "Forbidden" }, 403);
  }

  await next();
};

// Login endpoint for user authentication
app.post("/api/login", async (c) => {
  const { username, password } = await c.req.json();

  // Hardcoded user credentials for demonstration
  const validUser = "user";
  const validPass = "password";

  if (username !== validUser || password !== validPass) {
    return c.json({ error: "Invalid credentials" }, 401);
  }

  const token = jwt.sign({ userId: 1, name: "Tester" }, USER_JWT_SECRET, {
    expiresIn: "1h",
  });
  return c.json({ token });
});

// API routes ---
app.get("/api/files", userAuth, (c) => {
  return c.json(loadMeta());
});

app.get("/api/files/:id", userAuth, async (c) => {
  console.log("/api/files/:id");
  const id = c.req.param("id");
  const found = findFilePath(id);
  if (!found) return c.text("Not found", 404);

  const { meta } = found;
  return c.json(meta);
});

app.post("/api/files/:id/rename", userAuth, async (c) => {
  console.log("/api/files/:id/rename");
  const id = c.req.param("id");
  const { name } = await c.req.json();

  if (!name || typeof name !== "string") {
    return c.json({ error: "Invalid name" }, 400);
  }

  const meta = loadMeta();
  const idx = meta.findIndex((f) => f.id === id);
  if (idx < 0) return c.notFound();

  meta[idx].name = name;
  meta[idx].updatedAt = new Date().toISOString();
  saveMeta(meta);

  return c.json({ ok: true });
});

app.post("/api/files", userAuth, async (c) => {
  console.log("/api/files");
  const body = await c.req.json().catch(() => null);

  const id = crypto.randomUUID();
  const docType: DocumentType = body.type;
  const ext: FileExtension = documentTypeToExtension[docType];
  console.log(ext);

  const template = path.join(TEMPLATES_DIR, `blank.${ext}`);

  if (!fs.existsSync(template)) {
    return c.json(
      { error: `Missing template: files/templates/blank.${ext}` },
      500,
    );
  }

  const name = `Untitled.${ext}`;
  const out = path.join(STORE_DIR, `${id}.${ext}`);
  fs.copyFileSync(template, out);

  const now = new Date().toISOString();
  const meta = loadMeta();
  meta.unshift({ id, name, ext, createdAt: now, updatedAt: now });
  saveMeta(meta);

  return c.json({ id });
});

// OnlyOffice config (called by iframe with user JWT)
app.get("/onlyoffice/config/:id", userAuth, (c) => {
  console.log("/onlyoffice/config/:id");
  const id = c.req.param("id");
  const found = findFilePath(id);
  if (!found) return c.json({ error: "Not found" }, 404);

  const { meta } = found;
  const user = c.get("user") as any;

  const documentType: DocumentType = extensionToDocumentType[meta.ext];
  const safeTs = Date.now();
  const config: any = {
    documentType,
    document: {
      fileType: meta.ext,
      title: meta.name,
      url: `http://192.168.1.124:${PORT}/files/${encodeURIComponent(meta.id)}`,
      key: `${meta.id}-${safeTs}`,
    },
    editorConfig: {
      mode: "edit",
      lang: "en",
      user: { id: user.userId, name: user.name },
      callbackUrl: `http://192.168.1.124:${PORT}/onlyoffice/callback/${meta.id}`,
      customization: {
        forcesave: true,
      },
    },
    permissions: { edit: true },
  };

  const token = jwt.sign(config, JWT_SECRET);
  config.token = token;

  return c.json(config);
});

// This endpoint is public
app.get("/onlyoffice/host", (c) => {
  // expects ?id=<fileId>
  return c.html(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    html, body { margin:0; height:100%; overflow:hidden; }
    #editor { width:100%; height:100%; }
  </style>
</head>
<body>
  <div id="editor"></div>

  <script src="http://192.168.1.92:7072/web-apps/apps/api/documents/api.js"></script>
  <script>
    const id = new URLSearchParams(location.search).get("id");
    let bearerToken = null;

    if (!id) {
      document.body.innerHTML = "<pre>Missing ?id</pre>";
    } else {
      // Ask parent for the user JWT
      window.parent.postMessage(
        { type: 'REQUEST_BEARER_TOKEN' },
        window.location.origin
      );

      // Receive token from parent
      window.addEventListener('message', (event) => {
        if (event.origin !== window.location.origin) return;

        if (event.data?.type === 'BEARER_TOKEN') {
          bearerToken = event.data.token;
          initOnlyOffice();
        }
      });
    }
    // Fetch config with user JWT, then init editor
    function initOnlyOffice() {
      fetch("/onlyoffice/config/" + encodeURIComponent(id), {
        headers: {
          Authorization: "Bearer " + bearerToken,
        },
      })
        .then(r => r.json())
        .then(cfg => {
          if (cfg.error) throw new Error(cfg.error);
          new DocsAPI.DocEditor("editor", cfg);
        })
        .catch(err => {
          document.body.innerHTML = "<pre>" + err.message + "</pre>";
        });
    }
  </script>
</body>
</html>`);
});

// Below endpoints are called by onlyoffice editor iframe, protected by JWT (Server to Server)
app.get("/files/:id", (c) => {
  console.log("/files/:id");

  // Verify JWT sent by onlyoffice.
  const authHeader = c.req.header("Authorization");
  const token = authHeader?.replace("Bearer ", "");
  if (!token) return c.text("Unauthorized", 401);

  try {
    jwt.verify(token, JWT_SECRET);
  } catch {
    return c.text("Forbidden", 403);
  }

  console.log("JWT token verified. Action authorized.");

  const id = c.req.param("id");
  const found = findFilePath(id);

  console.log(id);
  console.log(found);

  if (!found) return c.text("Not found", 404);

  const { meta, filePath } = found;
  const buf = fs.readFileSync(filePath);

  const contentType =
    meta.ext === "docx"
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  return new Response(buf, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${meta.name}"`,
    },
  });
});

app.post("/onlyoffice/callback/:id", async (c) => {
  // Verify JWT sent by onlyoffice.
  const authHeader = c.req.header("Authorization");
  const token = authHeader?.replace("Bearer ", "");
  if (!token) return c.text("Unauthorized", 401);

  try {
    jwt.verify(token, JWT_SECRET);
  } catch {
    return c.text("Forbidden", 403);
  }

  console.log("JWT token verified. Action authorized.");

  const id = c.req.param("id");
  const found = findFilePath(id);
  if (!found) return c.json({ error: 0 });

  const body = await c.req.json().catch(() => null);
  const status = body?.status;
  const url = body?.url;

  // Save-ready statuses (common): 2 (mustsave), 6 (forcesave)
  if (SAVE_STATUSES.includes(status) && typeof url === "string") {
    const resp = await fetch(url);
    if (resp.ok) {
      const arr = new Uint8Array(await resp.arrayBuffer());
      fs.writeFileSync(found.filePath, arr);

      // bump updatedAt so document.key changes next time
      const meta = loadMeta();
      const idx = meta.findIndex((m) => m.id === id);
      if (idx >= 0) {
        meta[idx].updatedAt = new Date().toISOString();
        saveMeta(meta);
      }
    }
  }

  return c.json({ error: 0 });
});


app.get("/api/files/:id/download", userAuth, (c) => {
  const id = c.req.param("id");
  const found = findFilePath(id);
  if (!found) return c.text("Not found", 404);

  const { meta, filePath } = found;
  const buf = fs.readFileSync(filePath);

  const mimeTypes: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  };

  return new Response(buf, {
    headers: {
      "Content-Type": mimeTypes[meta.ext] || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${meta.name}"`,
    },
  });
});

app.post("/api/sign-document", userAuth, async (c) => {
  const formData = await c.req.formData();
  const pdfFile = formData.get("pdf_file") as File | null;
  if (!pdfFile) return c.json({ error: "No PDF file provided" }, 400);
  const originalFilename =
    (formData.get("original_filename") as string) || pdfFile.name || "document.pdf";
  const pdfBytes = new Uint8Array(await pdfFile.arrayBuffer());
  try {
    // 1. Load the PDF and add a signature placeholder
    const pdfDoc = await PDFDocument.load(pdfBytes);
    pdflibAddPlaceholder({
      pdfDoc,
      reason: "Document approved",
      location: "Berlin",
      name: "ResiScan Signature",
      contactInfo: "",
    });
    const pdfWithPlaceholder = await pdfDoc.save();
    // 2. Load the P12 certificate and sign
    const certBuffer = fs.readFileSync(CERT_FILE);
    const signer = new P12Signer(certBuffer, { passphrase: CERT_PASSWORD });
    const signPdf = new SignPdf();
    const signedPdfBuffer = await signPdf.sign(Buffer.from(pdfWithPlaceholder), signer);
    // 3. Return signed PDF
    const baseName = path.basename(originalFilename, path.extname(originalFilename));
    const downloadName = `${baseName}_signed.pdf`;
    return new Response(new Uint8Array(signedPdfBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${downloadName}"`,
        "X-Download-Filename": downloadName,
      },
    });
  } catch (err: any) {
    console.error("Signing error:", err);
    return c.json({ error: `Signing failed: ${err.message}` }, 500);
  }
});

app.get("/api/cert-info", userAuth, (c) => {
  try {
    const p12Buffer = fs.readFileSync(CERT_FILE);
    const p12Asn1 = forge.asn1.fromDer(p12Buffer.toString("binary"));
    const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, CERT_PASSWORD);

    const certBags = p12.getBags({ bagType: forge.pki.oids.certBag });
    const certBag = certBags[forge.pki.oids.certBag]?.[0];
    if (!certBag?.cert) return c.json({ error: "No certificate found in P12" }, 500);

    const cert = certBag.cert;
    const getAttr = (oid: string) =>
      cert.subject.getField(oid)?.value ?? "";
    const getIssuerAttr = (oid: string) =>
      cert.issuer.getField(oid)?.value ?? "";

    return c.json({
      subject_cn: getAttr("CN"),
      issuer_cn: getIssuerAttr("CN") || getIssuerAttr("O"),
      email: getAttr("E") || getAttr("1.2.840.113549.1.9.1"),
      valid_from: cert.validity.notBefore.toISOString(),
      valid_until: cert.validity.notAfter.toISOString(),
      serial_number: cert.serialNumber,
    });
  } catch (err: any) {
    return c.json({ error: `Failed to read certificate: ${err.message}` }, 500);
  }
});

serve(
  {
    fetch: app.fetch,
    port: PORT,
  },
  (info) => {
    console.log(`Hono server running on http://localhost:${info.port}`);
  },
);
