import { useEffect, useRef } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '../firebase'
import { registerPushDevice } from '../pushNotifications'

export const usePushNotifications = () => {
  const registered = useRef(false)

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (user) => {
      if (!user || registered.current || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
      void registerPushDevice()
        .then(() => { registered.current = true })
        .catch((error) => console.error('Push subscription registration failed:', error))
    })
  }, [])
}
