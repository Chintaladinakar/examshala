import type { Material } from '@/components/school/materials/types';

export { iconForType, labelForType, MATERIAL_TYPES } from '@/components/school/materials/types';

/**
 * `GET /api/materials` includes the stored file on every row, which is the only
 * place a real size and media type come from — a material's `type` is just the
 * kind the teacher picked when uploading.
 */
export type StudentMaterial = Material & {
  UploadedFile?: { originalName: string; mimeType: string; sizeBytes: number } | null;
};

/**
 * What a student may open. The materials endpoint does not filter by
 * visibility, so drafts, scheduled and taken-down material come back too;
 * only published material belongs on a student's screen.
 */
export function isVisibleToStudent(material: StudentMaterial): boolean {
  return (material.visibility ?? 'published').toLowerCase() === 'published';
}

export function isLink(material: StudentMaterial): boolean {
  return material.type.toUpperCase() === 'LINK';
}
