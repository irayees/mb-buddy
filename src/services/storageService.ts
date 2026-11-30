import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { storage } from '../firebase/config';
import { AttachmentMetadata } from '../types/badge';
import { compressImageForWorkbook } from '../utils/imageCompression';

const MAX_FILE_BYTES = 15 * 1024 * 1024;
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
    throw new Error('File exceeds the 15 MB limit.');
  }

  const fileId = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const storagePath = `users/${uid}/enrollments/${enrollmentId}/requirements/${requirementId}/${fileId}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, uploadBlob, {
      contentType: finalMime,
    });

    task.on(
      'state_changed',
      (snap) => {
        const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
        onProgress?.(pct);
      },
      (err) => reject(err),
      async () => {
        const downloadUrl = await getDownloadURL(task.snapshot.ref);
        resolve({
          id: fileId,
          storagePath,
          downloadUrl,
          filename: file.name,
          mimeType: finalMime,
          sizeBytes: uploadBlob.size,
          width,
          height,
          uploadedAt: new Date().toISOString(),
        });
      }
    );
  });
}

export async function deleteRequirementAttachment(storagePath: string): Promise<void> {
  const storageRef = ref(storage, storagePath);
  await deleteObject(storageRef);
}
