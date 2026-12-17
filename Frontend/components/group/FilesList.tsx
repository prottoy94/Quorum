import type { Material } from '@/lib/types'
import { formatDate } from '@/lib/time'

type FilesListProps = {
  files: Material[]
}

// Turns a size in bytes into "2.4 MB" or "640 KB".
function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${Math.round(bytes / 1024)} KB`
}

// Takes the file type from the name: "notes.pdf" -> "PDF".
function fileType(fileName: string) {
  const parts = fileName.split('.')
  return parts[parts.length - 1].toUpperCase().slice(0, 4)
}

// The files the members uploaded to the group.
// (Uploading files is added in Phase 4, from the Live Room.)
function FilesList({ files }: FilesListProps) {
  return (
    <section className="list-section">
      <h2 className="section-title">
        Files <span className="count">{files.length}</span>
      </h2>

      {files.length === 0 && (
        <p className="page-note box">No files yet. Files you share in the Live Room will show up here.</p>
      )}

      {files.length > 0 && (
        <div className="box file-table">
          {files.map((file) => (
            <div key={file.id} className="file-row">
              <span className="file-type">{fileType(file.fileName)}</span>
              <span className="file-name">{file.fileName}</span>
              <span className="file-info">{file.uploadedBy.name}</span>
              <span className="file-info">{formatFileSize(file.size)}</span>
              <span className="file-info">{formatDate(file.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default FilesList
