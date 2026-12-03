import type { ReactNode } from 'react'

/** An inline error shown right under the field it is about. */
export function ErrorText({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p className="error-text" id={id} role="alert">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="8" cy="8" r="6.5" />
        <path d="M8 4.5v4.2M8 11v.5" />
      </svg>
      <span>{children}</span>
    </p>
  )
}
