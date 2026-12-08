import { createBrowserRouter } from 'react-router'
import { RequireAuth } from './components/RequireAuth.tsx'
import { FilesPage } from './features/files/FilesPage.tsx'
import { MagicPage } from './features/magic/MagicPage.tsx'
import { MessagePage } from './features/messages/MessagePage.tsx'
import { UploadPage } from './features/upload/UploadPage.tsx'
import { AuthCallbackPage } from './pages/AuthCallbackPage.tsx'
import { HomePage } from './pages/HomePage.tsx'
import { LogoutPage } from './pages/LogoutPage.tsx'

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  {
    path: '/files',
    element: (
      <RequireAuth>
        <FilesPage />
      </RequireAuth>
    )
  },
  { path: '/upload', element: <UploadPage /> },
  { path: '/magic', element: <MagicPage /> },
  {
    path: '/hijames',
    element: (
      <MessagePage
        recipient="james"
        title="Messages for James!"
        placeholder="Share a story, send a wish, or tell 'future James' about his current childhood self! (Favorite activities, what makes him laugh, etc)."
      />
    )
  },
  { path: '/auth_callback', element: <AuthCallbackPage /> },
  { path: '/logout', element: <LogoutPage /> }
])
