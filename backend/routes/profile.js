import express from 'express'
import User from '../models/User.js'
import { findOrCreateOrBindUser, purgeUserCompletely } from '../utils/userUtils.js'
import { isPermanentAdmin } from '../middleware/rbac.js'
import { sendNotificationToUsers } from '../utils/messaging.js'

const router = express.Router()

router.get('/', async (req, res) => {
  const firebaseUser = req.user
  if (!firebaseUser) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  try {
    const user = await findOrCreateOrBindUser(firebaseUser)

    res.json({
      uid: user.uid,
      email: user.email,
      contactEmail: user.contactEmail || '',
      name: user.name,
      role: user.role,
      username: user.username || '',
      isWarned: !!user.isWarned,
    })
  } catch (error) {
    console.error('Profile route error:', error)
    res.status(500).json({ error: 'Unable to load profile' })
  }
})

router.post('/push-subscription', async (req, res) => {
  const firebaseUser = req.user
  if (!firebaseUser) return res.status(401).json({ error: 'Unauthorized' })

  const subscription = req.body || {}
  if (
    typeof subscription.endpoint !== 'string' || !subscription.endpoint.startsWith('https://') ||
    typeof subscription.keys?.p256dh !== 'string' || !subscription.keys.p256dh ||
    typeof subscription.keys?.auth !== 'string' || !subscription.keys.auth
  ) {
    return res.status(400).json({ error: 'A valid Web Push subscription is required.' })
  }

  try {
    // A first sign-in can request its token before the profile loading request
    // creates the MongoDB user. Resolve/create it here to avoid losing the token.
    const user = await findOrCreateOrBindUser(firebaseUser)

    const nextSubscription = {
      endpoint: subscription.endpoint,
      expirationTime: subscription.expirationTime || null,
      keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
    }
    // A browser profile has one push subscription; prevent an account switch
    // on the same device from leaving notifications attached to the prior user.
    await User.updateMany(
      { _id: { $ne: user._id } },
      { $pull: { pushSubscriptions: { endpoint: nextSubscription.endpoint } } },
    )
    user.pushSubscriptions = (user.pushSubscriptions || [])
      .filter((saved) => saved.endpoint !== nextSubscription.endpoint)
    user.pushSubscriptions.push(nextSubscription)
    await user.save()

    res.json({ ok: true, registered: true })
  } catch (error) {
    console.error('Push subscription registration failed:', error)
    res.status(500).json({ error: 'Unable to register this device for push notifications.' })
  }
})

router.post('/push-subscription/test', async (req, res) => {
  const firebaseUser = req.user
  if (!firebaseUser) return res.status(401).json({ error: 'Unauthorized' })

  try {
    const user = await findOrCreateOrBindUser(firebaseUser)
    const result = await sendNotificationToUsers(
      [user._id],
      'Notification Test',
      'Your phone can receive notifications.',
      { type: 'notification-test', url: '/settings' },
    )
    res.json(result)
  } catch (error) {
    console.error('Notification test failed:', error)
    res.status(500).json({ error: 'Unable to send a test notification.' })
  }
})

router.patch('/', async (req, res) => {
  const firebaseUser = req.user
  if (!firebaseUser) return res.status(401).json({ error: 'Unauthorized' })

  const { name, username, contactEmail } = req.body

  try {
    const user = await User.findOne({ uid: firebaseUser.uid })
    if (!user) return res.status(404).json({ error: 'User not found' })

    if (name !== undefined) user.name = name

    if (contactEmail !== undefined) {
      const cleanContactEmail = typeof contactEmail === 'string' ? contactEmail.trim().toLowerCase() : ''
      if (cleanContactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanContactEmail)) {
        return res.status(400).json({ error: 'Enter a valid contact email address' })
      }
      user.contactEmail = cleanContactEmail
    }
    
    if (username !== undefined) {
      if (username.trim() === '') {
        user.username = undefined // clear username
      } else {
        // check uniqueness
        const existing = await User.findOne({ username, _id: { $ne: user._id } })
        if (existing) {
          return res.status(400).json({ error: 'Username already taken' })
        }
        user.username = username
      }
    }

    await user.save()

    res.json({
      uid: user.uid,
      email: user.email,
      contactEmail: user.contactEmail || '',
      name: user.name,
      role: user.role,
      username: user.username || '',
      isWarned: !!user.isWarned,
    })
  } catch (error) {
    console.error('Profile update error:', error)
    res.status(500).json({ error: 'Unable to update profile' })
  }
})

router.delete('/', async (req, res) => {
  const firebaseUser = req.user
  if (!firebaseUser) return res.status(401).json({ error: 'Unauthorized' })

  try {
    const user = await User.findOne({
      $or: [
        { uid: firebaseUser.uid },
        ...(firebaseUser.email ? [{ email: firebaseUser.email.trim().toLowerCase() }] : []),
      ],
    })
    if (!user) return res.status(404).json({ error: 'User not found' })

    if (isPermanentAdmin(user.email) || isPermanentAdmin(firebaseUser.email)) {
      return res.status(400).json({ error: 'Cannot delete the permanent admin account' })
    }

    await purgeUserCompletely(user)

    res.json({ message: 'Account deleted successfully' })
  } catch (error) {
    console.error('Self account deletion failed:', error)
    res.status(500).json({ error: 'Unable to delete account' })
  }
})

export default router;
