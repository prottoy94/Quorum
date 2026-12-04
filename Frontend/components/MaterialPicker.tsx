import { sampleMaterials } from '@/lib/materials'

type MaterialPickerProps = {
  selectedIds: string[]
  onToggle: (id: string) => void
}

// The list of study files. Every ticked file is sent with the question.
function MaterialPicker({ selectedIds, onToggle }: MaterialPickerProps) {
  return (
    <div className="materials">
      <p className="section-title">Shared files</p>
      {sampleMaterials.map((material) => (
        <label key={material.id} className="material">
          <input
            type="checkbox"
            checked={selectedIds.includes(material.id)}
            onChange={() => onToggle(material.id)}
          />
          {material.fileName}
        </label>
      ))}
    </div>
  )
}

export default MaterialPicker
