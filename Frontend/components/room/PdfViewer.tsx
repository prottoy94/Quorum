import { Document, Page, pdfjs } from 'react-pdf'

// react-pdf reads the PDF in a "worker" (a helper that runs in the background).
// This line tells it where the worker file is. It must be in the same file as <Document>.
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()

type PdfViewerProps = {
  fileUrl: string
  page: number
  onPageCount: (count: number) => void // tells the parent how many pages the PDF has
}

// Shows one page of a PDF.
// (FileScreen loads this file only in the browser, because react-pdf can't run on the server.)
function PdfViewer({ fileUrl, page, onPageCount }: PdfViewerProps) {
  function handleLoadSuccess(pdf: { numPages: number }) {
    onPageCount(pdf.numPages)
  }

  return (
    <Document
      file={fileUrl}
      onLoadSuccess={handleLoadSuccess}
      loading={<p className="hint">Opening the PDF…</p>}
      error={<p className="hint">Could not open this PDF.</p>}
    >
      <Page
        className="pdf-page"
        pageNumber={page}
        width={680}
        renderTextLayer={false}
        renderAnnotationLayer={false}
      />
    </Document>
  )
}

export default PdfViewer
