import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge'

// Microsoft sends the user (or the hidden token-refresh iframe) back to /auth_callback, which
// serves this standalone page instead of the React app. It hands the response to the main
// window; for a full-page login redirect it navigates back to where the user started.
broadcastResponseToMainFrame().catch((err: unknown) => {
  console.error('Authentication redirect failed', err)
})
