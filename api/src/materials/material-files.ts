import { BadRequestException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { diskStorage } from "multer";

// What we accept. The extension decides the type: the browser's own claim is not trusted.
export const ALLOWED_FILE_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

// Read at request time (not at import time) so the value from .env is already loaded
export function getUploadsDir() {
  const dir = path.resolve(process.env.UPLOADS_DIR ?? "./uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Busboy reads file names as latin1, so "নোট.pdf" would arrive garbled. Undo that.
export function cleanFileName(originalName: string) {
  const looksLatin1 = [...originalName].every((char) => char.charCodeAt(0) <= 255);
  const decoded = looksLatin1 ? Buffer.from(originalName, "latin1").toString("utf8") : originalName;
  return path.posix.basename(decoded.replace(/\\/g, "/")).slice(0, 200) || "file";
}

export const uploadOptions = {
  storage: diskStorage({
    destination: (_req, _file, callback) => callback(null, getUploadsDir()),
    // the file on disk is <random id>.<ext>; the real name only lives in the database
    filename: (_req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${randomUUID()}${extension}`);
    },
  }),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (
    _req: unknown,
    file: { originalname: string },
    callback: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!(extension in ALLOWED_FILE_TYPES)) {
      callback(new BadRequestException("File type not allowed. Use pdf, png, jpg, txt, md, docx or pptx."), false);
      return;
    }
    callback(null, true);
  },
};