// The study files the agent can read on this test page.
// They live in the agent/samples folder.
// Later the real files will come from the files the group uploads.

export type Material = {
  id: string
  fileName: string
  mimeType: string
}

export const sampleMaterials: Material[] = [
  { id: 'm1', fileName: 'newtons_laws.pdf', mimeType: 'application/pdf' },
  { id: 'm2', fileName: 'entropy_notes.md', mimeType: 'text/markdown' },
]
