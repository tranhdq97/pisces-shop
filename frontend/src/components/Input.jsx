// Labeled form fields that share one look. Usage:
// <Input label="Email" type="email" error={errors.email} />
// <Select label="Role" value={role} onChange={...}>...options</Select>
// <Textarea label="Note" rows={3} />

import { forwardRef, useId } from 'react'

const control = (error) => `
  w-full rounded-lg border bg-white text-base sm:text-sm outline-none transition
  focus:border-brand-500 focus:ring-2 focus:ring-brand-100
  disabled:bg-slate-50 disabled:text-muted
  ${error ? 'border-red-400' : 'border-border'}
`

/** Label, error text and the ids that tie them to the control for screen readers. */
function Field({ id, label, error, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {label && <label htmlFor={id} className="text-sm font-medium text-slate-700">{label}</label>}
      {children}
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  )
}

const aria = (id, error) => (error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {})

const Input = forwardRef(function Input({ label, error, className = '', endAdornment, id, ...props }, ref) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <Field id={fieldId} label={label} error={error}>
      <div className={endAdornment ? 'relative' : undefined}>
        <input
          ref={ref}
          id={fieldId}
          className={`h-11 pl-3 ${endAdornment ? 'pr-12' : 'pr-3'} ${control(error)} ${className}`}
          {...aria(fieldId, error)}
          {...props}
        />
        {endAdornment && (
          <div className="absolute inset-y-0 right-0 flex items-center">{endAdornment}</div>
        )}
      </div>
    </Field>
  )
})

export function Select({ label, error, className = '', id, children, ...props }) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <Field id={fieldId} label={label} error={error}>
      <select id={fieldId} className={`h-11 px-3 ${control(error)} ${className}`} {...aria(fieldId, error)} {...props}>
        {children}
      </select>
    </Field>
  )
}

export function Textarea({ label, error, className = '', id, ...props }) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <Field id={fieldId} label={label} error={error}>
      <textarea id={fieldId} className={`px-3 py-2 ${control(error)} ${className}`} {...aria(fieldId, error)} {...props} />
    </Field>
  )
}

export default Input
