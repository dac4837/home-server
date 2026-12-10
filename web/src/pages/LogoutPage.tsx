import { useMsal } from '@azure/msal-react'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router'

export function LogoutPage() {
  const { instance } = useMsal()
  const [searchParams] = useSearchParams()
  const expired = searchParams.get('expired') === 'true'

  useEffect(() => {
    const logout = async () => {
      try {
        await instance.clearCache()
        await instance.logoutRedirect()
      } catch (err) {
        console.error('Logout failed', err)
      }
    }
    void logout()
  }, [instance])

  return <p className="mt-4">{expired ? 'Session expired, logging out...' : 'Logging out...'}</p>
}
