import { BACKEND_URL, VAPID_PUBLIC_KEY } from './config'
import { apiFetch } from './api'

const decodeVapidKey = (key: string): ArrayBuffer => {
  const normalized = key.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  const binary = window.atob(padded)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0)).buffer as ArrayBuffer
}

export async function registerPushDevice(): Promise<void> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    throw new Error('Web Push is not supported in this browser.')
  }
  if (!VAPID_PUBLIC_KEY) throw new Error('VITE_VAPID_PUBLIC_KEY is not configured in the frontend deployment.')

  if (Notification.permission !== 'granted') {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') throw new Error('Notification permission is not granted.')
  }

  const registration = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const key = decodeVapidKey(VAPID_PUBLIC_KEY)
  let subscription = await registration.pushManager.getSubscription()

  // FCM created an older PushSubscription with a different application key.
  // Replace it once, then retain the VAPID subscription on later visits.
  if (subscription && localStorage.getItem('push:vapid-public-key') !== VAPID_PUBLIC_KEY) {
    await subscription.unsubscribe()
    subscription = null
  }
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    })
  }

  const response = await apiFetch(`${BACKEND_URL}/api/profile/push-subscription`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(subscription.toJSON()),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    throw new Error(result.error || `Server could not save this push subscription (${response.status}).`)
  }
  localStorage.setItem('push:vapid-public-key', VAPID_PUBLIC_KEY)
}
