import { getToken } from 'firebase/messaging'
import { messaging } from './firebase'
import { BACKEND_URL } from './config'
import { apiFetch } from './api'

const VAPID_KEY = 'BAU9GDVtt33a3ktDiyHza3PZuBagmGDOFHKw-FHvvjCtEFj9_Ilzv3PsKFkC-oCt_UUXz6lIpyjRZlA6UNaFqpE'

export async function registerPushDevice(): Promise<void> {
  if (!messaging || !('serviceWorker' in navigator) || !('Notification' in window)) {
    throw new Error('Push notifications are not supported in this browser.')
  }
  if (Notification.permission !== 'granted') {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') throw new Error('Notification permission is not granted.')
  }

  const registration = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
  if (!token) throw new Error('Firebase did not create a device token.')

  const response = await apiFetch(`${BACKEND_URL}/api/profile/device-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw new Error(result.error || `Server could not save this device token (${response.status}).`)
  }
}
