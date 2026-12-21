import { Router } from 'express';
import { z } from 'zod';
import { protect } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { uploadMiddleware, uploadFile } from '../controllers/uploads.controller';

const router = Router();

// `validateBody` replaces `req.body` with the parsed value and zod drops keys it was not
// told about, so every field the controller reads has to be declared here — `purpose`
// included, or a student's submission upload is refused as if they had never set it.
const uploadFieldsSchema = z.object({
  materialType: z.string().min(1).max(20),
  purpose: z.enum(['material', 'submission']).optional(),
});

router.post(
  '/',
  protect,
  (req, res, next) => {
    uploadMiddleware(req, res, (err: any) => {
      if (err) {
        const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        res.status(status).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the 25MB upload limit.' : (err.message || 'Upload failed.') });
        return;
      }
      next();
    });
  },
  validateBody(uploadFieldsSchema),
  uploadFile
);

export default router;
