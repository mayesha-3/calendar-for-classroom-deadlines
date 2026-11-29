import mongoose from 'mongoose'

const pushSubscriptionSchema = new mongoose.Schema({
  endpoint: { type: String, required: true },
  expirationTime: { type: Number, default: null },
  keys: {
    p256dh: { type: String, required: true },
    auth: { type: String, required: true },
  },
}, { _id: false })

const userSchema = new mongoose.Schema(
  {
    uid: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, index: true },
    contactEmail: { type: String, trim: true, lowercase: true, default: '' },
    name: { type: String, required: false },
    role: {
      type: String,
      enum: ['admin', 'user'],
      default: 'user',
    },
    username: { type: String, unique: true, sparse: true },
    isWarned: { type: Boolean, default: false },
    fcmTokens: [{ type: String, trim: true }],
    pushSubscriptions: { type: [pushSubscriptionSchema], default: [] },
  },
  { timestamps: true },
)

const User = mongoose.models?.User || mongoose.model('User', userSchema)
export default User
