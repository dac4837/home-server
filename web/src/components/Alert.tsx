import type { ReactNode } from 'react'

interface AlertProps {
  variant: 'success' | 'danger' | 'warning' | 'info'
  children?: ReactNode
  onDismiss?: () => void
}

/** Bootstrap alert; renders nothing when there is no content. */
export function Alert({ variant, children, onDismiss }: AlertProps) {
  if (!children) return null
  return (
    <div className={`alert alert-${variant}${onDismiss ? ' alert-dismissible' : ''}`} role="alert">
      {children}
      {onDismiss && (
        <button type="button" className="btn-close" aria-label="Close" onClick={onDismiss} />
      )}
    </div>
  )
}
