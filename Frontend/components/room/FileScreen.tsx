import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { apiRequest, downloadFile } from '@/lib/api'
import { getSocket } from '@/lib/socket'
import { fileKind, fileType } from '@/lib/files'
import type { Material } from '@/lib/types'
import ScreenHeader from './ScreenHeader'

// The PDF viewer only works in the browser, so we tell Next.js not to load it on the server.
const PdfViewer = dynamic(() => import('./PdfViewer'), { ssr: false })

type FileScreenProps = {
  groupId: string
  materialId: string
  startPage: number // the page the presenter is on when we join
  isPresenter: boolean
  presenterName: string
  presenterText: string
  canStop: boolean
  onStop: () => void
}

// A file on the main screen.
//  - PDF:   one page at a time. The presenter turns the pages ("material:page"), everyone follows.
//  - Image: shown as a picture.
//  - Text:  .txt and .md files are shown as text.
//  - Other: .docx and .pptx can't be shown in the browser, so there is a Download link.
function FileScreen({ groupId, materialId, startPage, isPresenter, presenterName, presenterText, canStop, onStop }: FileScreenProps) {
  const [material, setMaterial] = useState<Material | null>(null)
  const [fileUrl, setFileUrl] = useState('') // a link to the downloaded file, inside the browser
  const [fileText, setFileText] = useState('')
  const [page, setPage] = useState(startPage)
  const [pageCount, setPageCount] = useState(0)
  const [errorText, setErrorText] = useState('')

  // Runs when the file opens: download it, then follow the presenter's page changes.
  useEffect(() => {
    let downloadedUrl = ''

    async function loadFile() {
      try {
        // There is no "get one file" request, so we take it from the group's file list.
        const files: Material[] = await apiRequest(`/groups/${groupId}/materials`)
        const file = files.find((item) => item.id === materialId)

        if (!file) {
          setErrorText('This file was not found.')
          return
        }

        setMaterial(file)

        const blob = await downloadFile(`/materials/${materialId}/file`)

        if (fileKind(file.mimeType) === 'text') {
          setFileText(await blob.text())
        } else {
          downloadedUrl = URL.createObjectURL(blob)
          setFileUrl(downloadedUrl)
        }
      } catch (error) {
        if (error instanceof Error) {
          setErrorText(error.message)
        }
      }
    }

    loadFile()

    const socket = getSocket()

    function handlePageChange(data: { page: number }) {
      setPage(data.page)
    }

    socket.on('material:page', handlePageChange)

    // Runs when the file leaves the screen: stop listening and free the downloaded file.
    return () => {
      socket.off('material:page', handlePageChange)
      if (downloadedUrl) {
        URL.revokeObjectURL(downloadedUrl)
      }
    }
  }, [groupId, materialId])

  // Only the presenter calls this. The others get the new page from the backend.
  function goToPage(newPage: number) {
    setPage(newPage)
    getSocket().emit('material:page', { groupId: groupId, page: newPage })
  }

  function showPreviousPage() {
    goToPage(page - 1)
  }

  function showNextPage() {
    goToPage(page + 1)
  }

  const kind = material ? fileKind(material.mimeType) : ''

  return (
    <>
      <ScreenHeader
        tag={material ? fileType(material.fileName) : 'FILE'}
        title={material ? material.fileName : 'Loading…'}
        presenterText={presenterText}
        canStop={canStop}
        onStop={onStop}
      />

      <div className="file-view">
        {errorText && <p className="hint">{errorText}</p>}

        {kind === 'pdf' && fileUrl && <PdfViewer fileUrl={fileUrl} page={page} onPageCount={setPageCount} />}

        {kind === 'image' && fileUrl && <img className="screen-image" src={fileUrl} alt={material?.fileName} />}

        {kind === 'text' && <pre className="screen-text">{fileText}</pre>}

        {kind === 'other' && fileUrl && (
          <div className="screen-message">
            <p>This file can&apos;t be shown on the main screen.</p>
            <a className="download-link" href={fileUrl} download={material?.fileName}>Download {material?.fileName}</a>
          </div>
        )}
      </div>

      {kind === 'pdf' && pageCount > 0 && (
        <div className="page-bar">
          {isPresenter && (
            <button className="soft-button" onClick={showPreviousPage} disabled={page <= 1}>‹ Previous</button>
          )}

          <span className="page-number">Page {page} of {pageCount}</span>

          {isPresenter && (
            <button className="soft-button" onClick={showNextPage} disabled={page >= pageCount}>Next ›</button>
          )}

          {!isPresenter && <span className="hint">Following {presenterName}</span>}
        </div>
      )}
    </>
  )
}

export default FileScreen
