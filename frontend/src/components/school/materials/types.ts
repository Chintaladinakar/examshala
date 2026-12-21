import {
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Link2,
  NotebookText,
  Presentation,
  type LucideIcon,
} from 'lucide-react';

export type ClassLite = { id: string; name: string };

export type Material = {
  id: string;
  title: string;
  type: string;
  fileUrl: string;
  uploadedFileId?: string | null;
  subject: string;
  chapter?: string | null;
  topic?: string | null;
  classId?: string | null;
  visibility: string;
  viewCount: number;
  downloadCount: number;
  uploadDate: string;
  UploadedBy?: { id: string; name: string } | null;
  Class?: ClassLite | null;
};

export type UploadedFile = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

/**
 * Mirrors `ALLOWED_KINDS_BY_TYPE` in `backend/src/lib/fileSignature.ts`. The
 * backend checks the file's magic bytes, so the `accept` list below is a hint
 * for the file picker, not the rule: a renamed file is still rejected.
 */
export const MATERIAL_TYPES: {
  value: string;
  label: string;
  /** What the backend will accept for this type, in plain words. */
  formats: string;
  accept: string;
  icon: LucideIcon;
}[] = [
  { value: 'PDF', label: 'PDF', formats: 'PDF', accept: '.pdf', icon: FileText },
  {
    value: 'NOTES',
    label: 'Notes',
    formats: 'PDF, Word, PowerPoint, Excel or plain text',
    accept: '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md',
    icon: NotebookText,
  },
  {
    value: 'DOC',
    label: 'Document',
    formats: 'Word or plain text',
    accept: '.doc,.docx,.txt,.md,.rtf',
    icon: FileText,
  },
  { value: 'PPT', label: 'Slides', formats: 'PowerPoint', accept: '.ppt,.pptx', icon: Presentation },
  { value: 'EXCEL', label: 'Spreadsheet', formats: 'Excel', accept: '.xls,.xlsx', icon: FileSpreadsheet },
  {
    value: 'IMAGE',
    label: 'Image',
    formats: 'JPEG, PNG, GIF or WebP',
    accept: '.jpg,.jpeg,.png,.gif,.webp',
    icon: FileImage,
  },
  { value: 'VIDEO', label: 'Video', formats: 'MP4 or WebM', accept: '.mp4,.webm', icon: FileVideo },
  { value: 'ZIP', label: 'Archive', formats: 'ZIP', accept: '.zip', icon: FileArchive },
  { value: 'LINK', label: 'Link', formats: 'A web address, nothing to upload', accept: '', icon: Link2 },
];

/** multer limit in `backend/src/controllers/uploads.controller.ts`. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export const VISIBILITIES: { value: string; label: string; description: string }[] = [
  { value: 'published', label: 'Published', description: 'Students in the class can open it now.' },
  { value: 'draft', label: 'Draft', description: 'Only you can see it.' },
  { value: 'scheduled', label: 'Scheduled', description: 'Held back until the date you set.' },
  { value: 'hidden', label: 'Hidden', description: 'Taken down without deleting it.' },
];

export function materialType(value: string) {
  return MATERIAL_TYPES.find((t) => t.value === value.toUpperCase());
}

export function iconForType(value: string): LucideIcon {
  return materialType(value)?.icon ?? FileText;
}

export function labelForType(value: string): string {
  return materialType(value)?.label ?? value;
}
