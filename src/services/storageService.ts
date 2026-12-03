import { AttachmentMetadata } from '../types/badge';
import { compressImageForWorkbook } from '../utils/imageCompression';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export async function uploadRequirementAttachment(params: {
  uid: string;
  enrollmentId: string;
  requirementId: string;
  file: File;
  onProgress?: (pct: number) => void;
}): Promise<AttachmentMetadata> {
  const { uid, enrollmentId, requirementId, file, onProgress } = params;

  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

  if (!cloudName || !uploadPreset) {
    throw new Error('Cloudinary is not configured. Check VITE_CLOUDINARY_CLOUD_NAME in .env.local.');
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Unsupported file type. Please upload a JPEG, PNG, PDF, or DOCX file.');
  }

  let uploadBlob: Blob = file;
  let width: number | undefined;
  let height: number | undefined;
  let finalMime = file.type;

  if (file.type.startsWith('image/')) {
    const compressed = await compressImageForWorkbook(file);
    uploadBlob = compressed.blob;
    width = compressed.width;
    height = compressed.height;
    finalMime = compressed.mimeType;
  }

  if (uploadBlob.size > MAX_FILE_BYTES) {
    throw new Error('File exceeds Cloudinary’s 10 MB free-tier upload limit.');
  }

  const fileId = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const folderPath = `mb-buddy/${uid}/${enrollmentId}/${requirementId}`;

  const formData = new FormData();
  formData.append('file', uploadBlob, file.name);
  formData.append('upload_preset', uploadPreset);
  formData.append('folder', folderPath);
  formData.append('public_id', fileId);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.round((event.loaded / event.total) * 100);
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const res = JSON.parse(xhr.responseText);
        resolve({
          id: fileId,
          storagePath: res.public_id ?? `${folderPath}/${fileId}`,
          downloadUrl: res.secure_url,
          filename: file.name,
          mimeType: finalMime,
          sizeBytes: uploadBlob.size,
          width: width ?? res.width,
          height: height ?? res.height,
          uploadedAt: new Date().toISOString(),
        });
      } else {
        let message = 'Upload failed. Please verify your Cloudinary preset is set to Unsigned.';
        try {
          const errJson = JSON.parse(xhr.responseText);
          if (errJson?.error?.message) message = errJson.error.message;
        } catch {
          // Use default error message
        }
        reject(new Error(message));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during file upload.'));
    xhr.send(formData);
  });
}

export async function unlinkFromWorkbook(_storagePath: string): Promise<void> {
  // Unsigned client uploads are unlinked from Firestore metadata on removal
  return Promise.resolve();
}

/** Backward-compatible name for existing response components. This only unlinks workbook metadata. */
export const deleteRequirementAttachment = unlinkFromWorkbook;
