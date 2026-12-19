"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadMaintenancePhoto = exports.uploadFuelReceipt = exports.uploadJobPhotos = void 0;
exports.toRelativeUploadPath = toRelativeUploadPath;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const multer_1 = __importDefault(require("multer"));
const env_1 = require("../config/env");
const errors_1 = require("../utils/errors");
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
function makeUploader(subdir, allowedMime) {
    const targetDir = path_1.default.resolve(env_1.env.UPLOAD_DIR, subdir);
    if (!fs_1.default.existsSync(targetDir)) {
        fs_1.default.mkdirSync(targetDir, { recursive: true });
    }
    const storage = multer_1.default.diskStorage({
        destination: (_req, _file, cb) => cb(null, targetDir),
        filename: (_req, file, cb) => {
            const ext = path_1.default.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
            const unique = `${Date.now()}-${crypto_1.default.randomBytes(8).toString('hex')}${ext}`;
            cb(null, unique);
        },
    });
    return (0, multer_1.default)({
        storage,
        limits: { fileSize: env_1.env.MAX_FILE_SIZE_MB * 1024 * 1024 },
        fileFilter: (_req, file, cb) => {
            if (!allowedMime.has(file.mimetype)) {
                return cb(new errors_1.BadRequestError(`Unsupported file type: ${file.mimetype}. Allowed: ${Array.from(allowedMime).join(', ')}`));
            }
            cb(null, true);
        },
    });
}
exports.uploadJobPhotos = makeUploader('jobs', ALLOWED_IMAGE_MIME);
exports.uploadFuelReceipt = makeUploader('fuel', ALLOWED_DOC_MIME);
exports.uploadMaintenancePhoto = makeUploader('maintenance', ALLOWED_DOC_MIME);
function toRelativeUploadPath(absPath) {
    return path_1.default.relative(process.cwd(), absPath).replace(/\\/g, '/');
}
//# sourceMappingURL=upload.middleware.js.map