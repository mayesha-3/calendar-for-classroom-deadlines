import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth'
import { FIREBASE_CONFIG, isFirebaseConfigured } from './config'

const firebaseApp = isFirebaseConfigured
  ? getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG)
  : null

export const auth = (firebaseApp ? getAuth(firebaseApp) : null) as Auth
export const googleProvider = new GoogleAuthProvider()
