import { useRef, useState } from 'react';
import { Camera, FileText, Trash2, Upload } from 'lucide-react';
import {
  deleteRequirementAttachment,
  uploadRequirementAttachment,
} from '../../services/storageService';
import { AttachmentMetadata } from '../../types/badge';
import { sanitizeHttpsUrl } from '../../utils/urlSanitizer';

interface MediaUploadResponseProps {
  uid: string;
  enrollmentId: string;
  requirementId: string;
  mode: 'photo' | 'multi_photo' | 'file';
  attachments: AttachmentMetadata[];
  onChange: (next: AttachmentMetadata[]) => void;
}

export function MediaUploadResponse({
  uid,
  enrollmentId,
  requirementId,
  mode,
  attachments,
  onChange,
}: MediaUploadResponseProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isMultiple = mode === 'multi_photo';
  const accept =
    mode === 'file'
      ? 'image/jpeg,image/png,application/pdf,.docx'
      : 'image/jpeg,image/png,image/webp';

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);

    try {
      const uploaded: AttachmentMetadata[] = [];
      for (const file of Array.from(files)) {
        setUploadPct(0);
        const meta = await uploadRequirementAttachment({
          uid,
          enrollmentId,
          requirementId,
          file,
          onProgress: (pct) => setUploadPct(pct),
        });
        uploaded.push(meta);
      }
      setUploadPct(null);
      onChange(isMultiple ? [...attachments, ...uploaded] : uploaded);
    } catch (err) {
      setUploadPct(null);
      setError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const updateCaption = (id: string, caption: string) => {
    onChange(attachments.map((a) => (a.id === id ? { ...a, caption } : a)));
  };

  const removeAttachment = async (item: AttachmentMetadata) => {
    try {
      await deleteRequirementAttachment(item.storagePath);
    } catch {
      // Ignore if file already missing in storage
    }
    onChange(attachments.filter((a) => a.id !== item.id));
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={isMultiple}
        onChange={(e) => handleFilesSelected(e.target.files)}
        className="hidden"
      />

      <button
        type="button"
        disabled={uploadPct !== null}
        onClick={() => inputRef.current?.click()}
        className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
      >
        {mode === 'file' ? <Upload className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
        {uploadPct !== null
          ? `Uploading ${uploadPct}%…`
          : mode === 'file'
          ? 'Upload File (PDF, JPG, PNG, DOCX)'
          : isMultiple
          ? 'Take Photo or Choose from Library'
          : 'Upload Photograph'}
      </button>

      {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

      {attachments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {attachments.map((item) => {
            const isImage = item.mimeType.startsWith('image/');
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
              >
                {isImage && sanitizeHttpsUrl(item.downloadUrl) ? (
                  <img
                    src={sanitizeHttpsUrl(item.downloadUrl)!}
                    alt={item.caption || item.filename}
                    className="max-h-56 w-auto mx-auto rounded-lg object-contain"
                  />
                ) : (
                  <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                    <FileText className="h-5 w-5 shrink-0 text-slate-500" />
                    <span className="truncate">{item.filename}</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Optional caption for workbook..."
                    value={item.caption ?? ''}
                    onChange={(e) => updateCaption(item.id, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => removeAttachment(item)}
                    aria-label="Remove attachment"
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
