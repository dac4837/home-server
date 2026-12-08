import { useState, type FormEvent } from 'react'
import { describeError, postJson } from '../../api/http.ts'
import { Alert } from '../../components/Alert.tsx'

interface MessagePageProps {
  /** Must match a recipient configured on the server. */
  recipient: string
  title: string
  placeholder: string
}

type Status = { kind: 'idle' | 'sending' | 'sent' } | { kind: 'error'; message: string }

/** "Hi <name>" page where visitors leave a message for one of the kids. */
export function MessagePage({ recipient, title, placeholder }: MessagePageProps) {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  const sending = status.kind === 'sending'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setStatus({ kind: 'sending' })
    try {
      await postJson(`/api/messages/${recipient}`, { name, message })
      setStatus({ kind: 'sent' })
      setName('')
      setMessage('')
    } catch (err) {
      setStatus({ kind: 'error', message: describeError(err, 'Error submitting message') })
    }
  }

  const edit = (setter: (value: string) => void) => (value: string) => {
    setStatus({ kind: 'idle' })
    setter(value)
  }

  return (
    <div className="py-4">
      <h1 className="text-center">{title}</h1>
      <Alert variant="success">{status.kind === 'sent' && 'Success!'}</Alert>
      <Alert variant="danger">{status.kind === 'error' && `Error: ${status.message}`}</Alert>
      <form onSubmit={submit}>
        <div className="mb-3 w-75">
          <label htmlFor="name" className="form-label">
            Your name
          </label>
          <input
            id="name"
            className="form-control"
            value={name}
            onChange={(e) => edit(setName)(e.target.value)}
            disabled={sending}
            required
          />
        </div>
        <div className="mb-3 w-75">
          <label htmlFor="message" className="form-label">
            Message
          </label>
          <textarea
            id="message"
            className="form-control"
            style={{ height: 300 }}
            value={message}
            placeholder={placeholder}
            onChange={(e) => edit(setMessage)(e.target.value)}
            disabled={sending}
            required
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={sending}>
          Submit
        </button>
      </form>
    </div>
  )
}
