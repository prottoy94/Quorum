import { useEffect, useState, type ChangeEvent } from 'react'
import { apiRequest, uploadFile } from '@/lib/api'
import { ALLOWED_EXTENSIONS, MAX_FILE_SIZE, fileExtension, fileType, formatFileSize } from '@/lib/files'
import type { Material } from '@/lib/types'
import Drawer from './Drawer'

type FilesDrawerProps = {
  groupId: string
  onShowFile: (materialId: string) => void
  onClose: () => void
}

type FileErrors = {
  file?: string
}

// The Files drawer: the files of this group.
//  - "Upload a file" sends a file to the backend (pdf, png, jpg, txt, md, docx, pptx; up to 20 MB).
//  - "Show" puts a file on the main screen for everyone.
function FilesDrawer({ groupId, onShowFile, onClose }: FilesDrawerProps) {
  const [files, setFiles] = useState<Material[]>([])
  const [statusText, setStatusText] = useState('Loading files…')
  const [errors, setErrors] = useState<FileErrors>({})
  const [isUploading, setIsUploading] = useState(false)

  // Runs when the drawer opens.
  useEffect(() => {
    loadFiles()
  }, [groupId])

  async function loadFiles() {
    try {
      const groupFiles: Material[] = await apiRequest(`/groups/${groupId}/materials`)
      setFiles(groupFiles)
      setStatusText('')
    } catch (error) {
      if (error instanceof Error) {
        setStatusText(error.message)
      }
    }
  }

  // Checks the chosen file and returns the problems it found (an empty object = no problems).
  function validate(file: File) {
    const newErrors: FileErrors = {}

    if (!ALLOWED_EXTENSIONS.includes(fileExtension(file.name))) {
      newErrors.file = 'This file type is not allowed. Use pdf, png, jpg, txt, md, docx or pptx.'
    } else if (file.size > MAX_FILE_SIZE) {
      newErrors.file = 'The file is too big. The limit is 20 MB.'
    }

    return newErrors
  }

  // Runs when you pick a file: check it, then upload it straight away.
  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) {
      return
    }

    const newErrors = validate(file)
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) {
      input.value = '' // clear the picker so the same file can be picked again
      return
    }

    setIsUploading(true)
    try {
      const material: Material = await uploadFile(`/groups/${groupId}/materials`, file)
      setFiles([material, ...files])
    } catch (error) {
      if (error instanceof Error) {
        setErrors({ file: error.message })
      }
    }
    setIsUploading(false)
    input.value = ''
  }

  return (
    <Drawer title="Files" onClose={onClose}>
      <div className="drawer-form">
        {/* The real file picker is hidden; the label looks like a button and opens it. */}
        <label className={isUploading ? 'drawer-button disabled' : 'drawer-button'}>
          {isUploading ? 'Uploading…' : 'Upload a file'}
          <input
            type="file"
            className="file-input"
            accept=".pdf,.png,.jpg,.jpeg,.txt,.md,.docx,.pptx"
            onChange={handleFileChange}
            disabled={isUploading}
          />
        </label>
        <p className="hint">PDF, images, text, Word or PowerPoint. Up to 20 MB.</p>
        {errors.file && <p className="drawer-error">{errors.file}</p>}
      </div>

      <h3 className="drawer-title">Group files</h3>

      {statusText && <p className="hint">{statusText}</p>}
      {!statusText && files.length === 0 && <p className="hint">No files yet. Upload the first one above.</p>}

      {files.map((file) => (
        <div key={file.id} className="drawer-row">
          <span className="drawer-file-type">{fileType(file.fileName)}</span>

          <div className="drawer-row-text">
            <p className="drawer-row-name">{file.fileName}</p>
            <p className="hint">{file.uploadedBy.name} · {formatFileSize(file.size)}</p>
          </div>

          <button className="soft-button" onClick={() => onShowFile(file.id)}>Show</button>
        </div>
      ))}
    </Drawer>
  )
}

export default FilesDrawer
