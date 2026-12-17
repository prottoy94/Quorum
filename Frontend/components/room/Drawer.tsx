import type { ReactNode } from 'react'

type DrawerProps = {
  title: string
  onClose: () => void
  children: ReactNode // what goes inside the drawer
}

// A panel that opens on the right side of the room, over the member tiles.
// The Notes and Files drawers both use it.
function Drawer({ title, onClose, children }: DrawerProps) {
  return (
    <aside className="drawer">
      <div className="drawer-header">
        <h2>{title}</h2>
        <button className="drawer-close" onClick={onClose} aria-label={`Close ${title}`}>×</button>
      </div>

      <div className="drawer-body">{children}</div>
    </aside>
  )
}

export default Drawer
