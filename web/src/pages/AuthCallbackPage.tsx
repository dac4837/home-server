import { Spinner } from '../components/Spinner.tsx'

/** Microsoft redirects here after login; MsalProvider then returns the user to where they were. */
export function AuthCallbackPage() {
  return <Spinner label="Signing in..." />
}
