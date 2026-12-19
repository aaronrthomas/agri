import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { env } from '../config/env';
import { BadRequestError } from '../utils/errors';

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_DOC_MIME = new Set([
  ...ALLOWED_IMAGE_MIME,
  'application/pdf',
]);

function makeUploader(subdir: string, allowedMime: Set<string>) {
  const targetDir = path.resolve(env.UPLOAD_DIR, subdir);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, targetDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
      const unique = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
      cb(null, unique);
    },
  });

  return multer({
    storage,
    limits: { fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!allowedMime.has(file.mimetype)) {
        return cb(
          new BadRequestError(`Unsupported file type: ${file.mimetype}. Allowed: ${Array.from(allowedMime).join(', ')}`),
        );
      }
      cb(null, true);
    },
  });
}

export const uploadJobPhotos = makeUploader('jobs', ALLOWED_IMAGE_MIME);
export const uploadFuelReceipt = makeUploader('fuel', ALLOWED_DOC_MIME);
export const uploadMaintenancePhoto = makeUploader('maintenance', ALLOWED_DOC_MIME);

export function toRelativeUploadPath(absPath: string): string {
  return path.relative(process.cwd(), absPath).replace(/\\/g, '/');
}
