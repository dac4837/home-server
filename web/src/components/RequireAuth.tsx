import { InteractionType } from '@azure/msal-browser'
import { MsalAuthenticationTemplate, useMsal } from '@azure/msal-react'
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { loginRequest } from '../auth/msal.ts'
import { Spinner } from './Spinner.tsx'

function AuthError() {
  return (
    <div className="alert alert-danger mt-4">
      <h2 className="h5">Authentication error</h2>
      Try <Link to="/logout">logging out</Link> and trying again. If this is your first time here,
      contact the site admin for access.
    </div>
  )
}

const Loading = () => <Spinner label="Signing in..." />

/** Renders children only for signed-in users, redirecting to Microsoft login otherwise. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { instance, accounts } = useMsal()
  const account = accounts[0]

  useEffect(() => {
    if (account) instance.setActiveAccount(account)
  }, [account, instance])

  return (
    <MsalAuthenticationTemplate
      interactionType={InteractionType.Redirect}
      authenticationRequest={loginRequest}
      errorComponent={AuthError}
      loadingComponent={Loading}
    >
      {account ? children : <Loading />}
    </MsalAuthenticationTemplate>
  )
}
