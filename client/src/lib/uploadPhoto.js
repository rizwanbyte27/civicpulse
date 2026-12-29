import { supabase } from "./supabase";

const BUCKET = import.meta.env.VITE_SUPABASE_PHOTO_BUCKET || "issue-photos";
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB, same limit as the storage bucket
const MAX_SIDE = 1600; // pixels; phone photos are shrunk to this before upload
const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Phone photos are often 4000+ pixels and several MB. Shrinking them makes
// uploads fast on mobile data and also removes hidden location data (EXIF).
async function shrinkImage(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

// Returns a sentence if the file can't be used, or null if it's fine.
export function checkPhoto(file) {
  if (!file) return "Please choose a photo.";
  if (!file.type.startsWith("image/")) return "Please choose an image file.";
  return null;
}

// Uploads a photo into the signed-in person's own folder and returns its public link.
export async function uploadPhoto(file) {
  const problem = checkPhoto(file);
  if (problem) throw new Error(problem);

  const photo = await shrinkImage(file);
  if (!EXTENSIONS[photo.type]) throw new Error("Photo must be a JPG, PNG or WebP image.");
  if (photo.size > MAX_BYTES) throw new Error("Photo must be 5 MB or smaller.");

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) throw new Error("Your login has expired. Please sign in again.");

  const path = `${userId}/${crypto.randomUUID()}.${EXTENSIONS[photo.type]}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, photo, { contentType: photo.type, upsert: false });

  if (error) throw new Error(`Photo upload failed: ${error.message}`);

  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
