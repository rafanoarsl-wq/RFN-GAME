
import express from "express";
import multer from "multer";

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.ROBLOX_API_KEY;
const UPLOAD_PASSWORD = process.env.UPLOAD_PASSWORD;

app.disable("x-powered-by");
app.use(express.static("public"));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 }
});

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function auth(req, res, next) {
  if (!API_KEY || !UPLOAD_PASSWORD) {
    return res.status(503).json({
      error: "Server belum dikonfigurasi."
    });
  }

  if (!safeEqual(req.get("x-upload-password") || "", UPLOAD_PASSWORD)) {
    return res.status(401).json({
      error: "Password uploader salah."
    });
  }

  next();
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "RFN STUDIO RBXM UPLOADER" });
});

app.post("/api/upload", auth, upload.single("fileContent"), async (req, res) => {
  try {
    const { displayName, description = "", userId } = req.body || {};

    if (!req.file) {
      return res.status(400).json({ error: "Pilih file RBXM." });
    }

    if (!req.file.originalname.toLowerCase().endsWith(".rbxm")) {
      return res.status(400).json({ error: "File harus .rbxm." });
    }

    if (!displayName?.trim()) {
      return res.status(400).json({ error: "Nama model wajib diisi." });
    }

    if (!/^\d{1,25}$/.test(String(userId || ""))) {
      return res.status(400).json({ error: "User ID harus angka." });
    }

    const form = new FormData();

    form.append("request", JSON.stringify({
      assetType: "Model",
      displayName: displayName.trim().slice(0, 50),
      description: String(description).slice(0, 1000),
      creationContext: {
        creator: { userId: String(userId) }
      }
    }));

    form.append(
      "fileContent",
      new Blob([req.file.buffer], { type: "model/x-rbxm" }),
      req.file.originalname
    );

    const response = await fetch(
      "https://apis.roblox.com/assets/v1/assets",
      {
        method: "POST",
        headers: { "x-api-key": API_KEY },
        body: form
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || data.error || "Roblox menolak upload."
      });
    }

    res.json({
      ok: true,
      message: "Permintaan upload diterima Roblox.",
      operationId: (data.path || "").split("/").pop() || null
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Kesalahan server." });
  }
});

app.get("/api/status/:operationId", auth, async (req, res) => {
  try {
    const id = req.params.operationId;

    if (!/^[A-Za-z0-9_-]{1,200}$/.test(id)) {
      return res.status(400).json({ error: "Operation ID tidak valid." });
    }

    const response = await fetch(
      "https://apis.roblox.com/assets/v1/operations/" + encodeURIComponent(id),
      {
        headers: { "x-api-key": API_KEY }
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.message || "Gagal memeriksa status."
      });
    }

    res.json(data);

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Kesalahan pemeriksaan status." });
  }
});

app.listen(PORT, () => {
  console.log("RFN STUDIO berjalan pada port " + PORT);
});
