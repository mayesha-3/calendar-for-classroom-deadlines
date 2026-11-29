import { sendNotification, setVapidDetails } from 'web-push'
import User from '../models/User.js'

let vapidConfigured = false

const configureWebPush = () => {
  const publicKey = process.env.VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const subject = process.env.VAPID_SUBJECT
  if (!publicKey || !privateKey || !subject) {
    const error = new Error('VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT are required.')
    error.code = 'push/vapid-not-configured'
    throw error
  }
  if (!vapidConfigured) {
    setVapidDetails(subject, publicKey, privateKey)
    vapidConfigured = true
  }
}

/** Send a Web Push notification to all subscriptions belonging to these users. */
export const sendNotificationToUsers = async (userIds, title, body, data = {}) => {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    return { successCount: 0, failureCount: 0, subscriptionCount: 0, errors: [] }
  }

  const users = await User.find({ _id: { $in: userIds } }).select('_id pushSubscriptions').lean()
  const subscriptionsByEndpoint = new Map()
  for (const user of users) {
    for (const subscription of user.pushSubscriptions || []) {
      if (subscription?.endpoint && subscription?.keys?.p256dh && subscription?.keys?.auth) {
        subscriptionsByEndpoint.set(subscription.endpoint, { userId: user._id, subscription })
      }
    }
  }

  const subscriptions = [...subscriptionsByEndpoint.values()]
  if (!subscriptions.length) {
    console.log(`No Web Push subscriptions found for ${userIds.length} target user(s).`)
    return { successCount: 0, failureCount: 0, subscriptionCount: 0, errors: [] }
  }

  try {
    configureWebPush()
  } catch (error) {
    console.error('Web Push is not configured:', error.code || error.message)
    return { successCount: 0, failureCount: subscriptions.length, subscriptionCount: subscriptions.length, errors: [error.code || 'push/not-configured'] }
  }

  const payload = JSON.stringify({ title, body, data })
  const results = await Promise.all(subscriptions.map(async ({ userId, subscription }) => {
    try {
      await sendNotification(subscription, payload, { TTL: 3600, urgency: 'high' })
      return { success: true }
    } catch (error) {
      const statusCode = Number(error.statusCode) || 0
      if (statusCode === 404 || statusCode === 410) {
        try {
          await User.updateOne({ _id: userId }, { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } })
        } catch (cleanupError) {
          console.error('Could not remove expired Web Push subscription:', cleanupError.message)
        }
      }
      return { success: false, error: statusCode ? `webpush/http-${statusCode}` : (error.code || 'webpush/send-failed') }
    }
  }))

  const errors = results.filter((result) => !result.success).map((result) => result.error)
  const successCount = results.length - errors.length
  console.log(`Web Push sent: ${successCount} successes, ${errors.length} failures`)
  if (errors.length) console.error('Web Push failures:', errors)
  return { successCount, failureCount: errors.length, subscriptionCount: subscriptions.length, errors }
}
