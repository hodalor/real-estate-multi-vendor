import multer from 'multer';
import { saveBuffer, saveImage, storageDriver } from '../services/storage.js';
import { ApiError } from '../utils/ApiError.js';

const FOLDERS = ['products', 'categories', 'branding', 'promotions', 'vendors', 'kyc', 'boosts', 'misc'];

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf';
    if (ok) cb(null, true);
    else cb(ApiError.badRequest(`${file.originalname} must be an image or PDF`));
  },
}).array('files', 10);

export async function uploadImages(req, res) {
  if (!req.files?.length) throw ApiError.badRequest('No files received');
  const folder = FOLDERS.includes(req.body.folder) ? req.body.folder : 'misc';
  const maxSize = folder === 'branding' || folder === 'vendors' ? 1200 : folder === 'kyc' ? 2000 : 1600;
  const urls = await Promise.all(
    req.files.map((f) =>
      f.mimetype === 'application/pdf'
        ? saveBuffer(f.buffer, { folder, ext: 'pdf', contentType: 'application/pdf' })
        : saveImage(f.buffer, { folder, maxSize })
    )
  );
  res.status(201).json({ urls, driver: storageDriver });
}
