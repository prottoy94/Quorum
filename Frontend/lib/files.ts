// The files the backend accepts, and the biggest size it allows.
export const ALLOWED_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'txt', 'md', 'docx', 'pptx']
export const MAX_FILE_SIZE = 20 * 1024 * 1024 // 20 MB

// Turns a size in bytes into "2.4 MB" or "640 KB".
export function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${Math.round(bytes / 1024)} KB`
}

// Takes the extension from the name: "Notes.PDF" -> "pdf".
export function fileExtension(fileName: string) {
  const parts = fileName.split('.')
  return parts[parts.length - 1].toLowerCase()
}

// The short label shown in file lists: "notes.pdf" -> "PDF".
export function fileType(fileName: string) {
  return fileExtension(fileName).toUpperCase().slice(0, 4)
}

// How the main screen can show a file:
//  'pdf'   -> page by page
//  'image' -> as a picture
//  'text'  -> as text (.txt and .md)
//  'other' -> can't be shown here (.docx, .pptx), only downloaded
export function fileKind(mimeType: string) {
  if (mimeType === 'application/pdf') {
    return 'pdf'
  }
  if (mimeType.startsWith('image/')) {
    return 'image'
  }
  if (mimeType.startsWith('text/')) {
    return 'text'
  }
  return 'other'
}
