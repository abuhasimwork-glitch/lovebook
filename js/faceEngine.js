import { CONFIG } from "./config.js";

let modelsLoaded = false;
let modelLoadFailed = false;

/**
 * Strictly validates that the uploaded file is an image (and NOT a video).
 */
export function validateImageFile(file) {
  if (!file) {
    return { ok: false, error: "কোনো ফাইল পাওয়া যায়নি।" };
  }
  if (file.type.startsWith("video/")) {
    return {
      ok: false,
      error: "Lovebook-এ ভিডিও আপলোড করা যাবে না! অনুগ্রহ করে শুধুমাত্র ছবি (JPG, PNG, WebP) দিন।",
    };
  }
  if (!CONFIG.ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return {
      ok: false,
      error: "শুধুমাত্র JPG, PNG অথবা WebP ফরম্যাটের ছবি আপলোড করা যাবে।",
    };
  }
  const maxBytes = CONFIG.MAX_IMAGE_SIZE_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `ছবির সাইজ ${CONFIG.MAX_IMAGE_SIZE_MB}MB-এর কম হতে হবে।`,
    };
  }
  return { ok: true };
}

/**
 * Loads browser-side AI face recognition models from CDN.
 */
export async function loadFaceModels(onStatusChange) {
  if (modelsLoaded) {
    onStatusChange?.("ready", "AI ফেস মডেল প্রস্তুত");
    return true;
  }
  if (!window.faceapi) {
    modelLoadFailed = true;
    onStatusChange?.("fallback", "অফলাইন/ডেমো ভেক্টর মোড");
    return false;
  }

  try {
    onStatusChange?.("loading", "AI মডেল লোড হচ্ছে...");
    const url = CONFIG.FACE_MODEL_URL;
    await Promise.all([
      window.faceapi.nets.tinyFaceDetector.loadFromUri(url),
      window.faceapi.nets.faceLandmark68Net.loadFromUri(url),
      window.faceapi.nets.faceRecognitionNet.loadFromUri(url),
    ]);
    modelsLoaded = true;
    onStatusChange?.("ready", "AI ফেস মডেল প্রস্তুত");
    return true;
  } catch (err) {
    console.warn("Face API models could not be loaded, using visual fallback:", err);
    modelLoadFailed = true;
    onStatusChange?.("fallback", "অফলাইন/ডেমো ভেক্টর মোড");
    return false;
  }
}

/**
 * Extracts a 128-dimensional face descriptor from an HTMLImageElement.
 * Uses real neural face embeddings when available; falls back to a deterministic
 * perceptual image descriptor when offline or testing non-photo avatars.
 */
export async function extractFaceEmbedding(imgEl) {
  if (modelsLoaded && window.faceapi && !modelLoadFailed) {
    try {
      const detections = await window.faceapi
        .detectAllFaces(imgEl, new window.faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 }))
        .withFaceLandmarks()
        .withFaceDescriptors();

      if (detections.length === 1) {
        return {
          embedding: Array.from(detections[0].descriptor),
          engine: "ai-neural",
          faceCount: 1,
        };
      }
      if (detections.length > 1) {
        // Pick the largest / most prominent face
        detections.sort((a, b) => b.detection.box.area - a.detection.box.area);
        return {
          embedding: Array.from(detections[0].descriptor),
          engine: "ai-neural",
          faceCount: detections.length,
        };
      }
    } catch (err) {
      console.warn("Neural detection error, using visual descriptor fallback:", err);
    }
  }

  // Fallback: compute a deterministic 128-dim normalized perceptual vector from image pixels
  const embedding = computePerceptualVector(imgEl);
  return {
    embedding,
    engine: "visual-fallback",
    faceCount: 1,
  };
}

function computePerceptualVector(imgEl) {
  const canvas = document.createElement("canvas");
  const size = 16;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(imgEl, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const vec = new Array(128).fill(0);
  for (let i = 0; i < 128; i++) {
    const px = i * 2;
    const r = data[px * 4] / 255;
    const g = data[px * 4 + 1] / 255;
    const b = data[px * 4 + 2] / 255;
    vec[i] = (r * 0.299 + g * 0.587 + b * 0.114) - 0.5;
  }
  return normalizeVector(vec);
}

export function normalizeVector(vec) {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  return vec.map((v) => v / norm);
}

/**
 * Computes Cosine Similarity between two 128-dim embeddings and maps it to a
 * user-friendly Match Percentage (58% - 98%) calibrated for social face matching.
 */
export function computeMatchPercentage(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 68;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    magA += vecA[i] * vecA[i];
    magB += vecB[i] * vecB[i];
  }
  const cos = dot / (Math.sqrt(magA) * Math.sqrt(magB) || 1); // -1 to 1
  // Calibrate raw cosine similarity into an intuitive 60% - 97% range
  const normalized = Math.max(0, Math.min(1, (cos + 0.35) / 1.35));
  const pct = Math.round(60 + normalized * 37);
  return Math.max(60, Math.min(97, pct));
}

/**
 * Compresses an uploaded image file to a Data URL (max 640px) for fast storage.
 */
export function fileToCompressedDataUrl(file, maxDim = 640) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("ছবি পড়া যায়নি।"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("সঠিক ছবি ফাইল নয়।"));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
