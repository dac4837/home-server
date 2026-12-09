import {
  InteractionRequiredAuthError,
  PublicClientApplication,
  type Configuration,
  type RedirectRequest
} from '@azure/msal-browser'

const CLIENT_ID = import.meta.env.VITE_CLIENT_ID
const SCOPE = import.meta.env.VITE_SCOPE

const msalConfig: Configuration = {
  auth: {
    clientId: CLIENT_ID,
    authority: 'https://login.microsoftonline.com/consumers',
    // served by the standalone bridge page (auth-bridge.html), not the React app
    redirectUri: `${window.location.origin}/auth_callback`,
    postLogoutRedirectUri: `${window.location.origin}/`
  },
  cache: { cacheLocation: 'localStorage' }
}

export const loginRequest: RedirectRequest = {
  scopes: [`api://${CLIENT_ID}/${SCOPE}`]
}

export const msalInstance = new PublicClientApplication(msalConfig)

/**
 * Access token for our API. Silently refreshes when possible and falls back to a login
 * redirect (which leaves the page) when Microsoft requires interaction.
 */
export async function getAccessToken({ forceRefresh = false } = {}): Promise<string> {
  const account = msalInstance.getActiveAccount() ?? msalInstance.getAllAccounts()[0]
  if (!account) {
    await msalInstance.loginRedirect(loginRequest)
    throw new Error('Redirecting to login')
  }

  try {
    const result = await msalInstance.acquireTokenSilent({ ...loginRequest, account, forceRefresh })
    return result.accessToken
  } catch (err) {
    if (err instanceof InteractionRequiredAuthError) {
      await msalInstance.acquireTokenRedirect({ ...loginRequest, account })
    }
    throw err
  }
}
