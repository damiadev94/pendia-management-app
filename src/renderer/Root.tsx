import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { App } from './App'
import { useSignedIn } from './lib/session'
import { LoginScreen } from './screens/LoginScreen'

/** The app, or the login while there is no session. */
export function Root(): React.JSX.Element {
  const signedIn = useSignedIn()
  const queryClient = useQueryClient()
  useEffect(() => {
    // Nothing of the data stays in memory after leaving.
    if (!signedIn) queryClient.clear()
  }, [signedIn, queryClient])
  return signedIn ? <App /> : <LoginScreen />
}
