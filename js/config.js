// Lovebook Configuration
// ----------------------
// Leave SUPABASE_URL and SUPABASE_ANON_KEY empty to run in instant Local Demo Mode.
// To connect your free Supabase backend, paste your Project URL & Anon Key below.

export const CONFIG = {
  APP_NAME: "Lovebook",
  SUPABASE_URL: "https://ocxvwdujiyhfwdkrvqdx.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9jeHZ3ZHVqaXloZndka3J2cWR4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwNzk4MzAsImV4cCI6MjExMjY1NTgzMH0.0ZyQLvFZ4NZKl0PZHtsJ1mqcFwipuzaJcsLRWgyeQQY",

  // Free CDN for @vladmandic/face-api pretrained weights
  FACE_MODEL_URL: "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model",

  // Strict image-only upload rules (NO videos allowed)
  ALLOWED_IMAGE_TYPES: ["image/jpeg", "image/png", "image/webp"],
  MAX_IMAGE_SIZE_MB: 5,
};

export function isCloudMode() {
  return Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY && window.supabase);
}
