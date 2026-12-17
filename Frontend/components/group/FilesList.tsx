import type { Material } from '@/lib/types'
import { formatDate } from '@/lib/time'
import { formatFileSize, fileType } from '@/lib/files'

type FilesListProps = {
  files: Material[]
}

// The files the members uploaded to the group (they upload them in the Live Room).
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
