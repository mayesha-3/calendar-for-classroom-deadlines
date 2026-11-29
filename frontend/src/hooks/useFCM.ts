import { useEffect, useRef } from 'react';
import { onMessage } from 'firebase/messaging';
import { messaging } from '../firebase';
import { getAuth } from 'firebase/auth';
import { registerPushDevice } from '../pushNotifications';

export const useFCM = (onWarning?: () => void) => {
  const registered = useRef(false);

  useEffect(() => {
    if (!messaging) return;

    const requestPermissionAndRegister = async () => {
      if (registered.current) return;
      
      try {
        await registerPushDevice();
        registered.current = true;
      } catch (err) {
        console.error('Push device registration failed:', err);
      }
    };

    const unsubscribe = getAuth().onAuthStateChanged((user) => {
      if (user) {
        requestPermissionAndRegister();
      }
    });

    const unsubMessage = onMessage(messaging, (payload) => {
      console.log('Foreground push received.');
      if (payload.data?.type === 'warning') {
        onWarning?.();
      }

      if (Notification.permission === 'granted') {
        const title = payload.notification?.title || payload.data?.title || 'KanbanKC Notification';
        const body = payload.notification?.body || payload.data?.body || '';
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, { body, icon: '/icon-192.png' }))
          .catch((err) => console.error('Could not display foreground notification:', err));
      }
    });

    return () => {
      unsubscribe();
      if (typeof unsubMessage === 'function') unsubMessage();
    };
  }, []);
};
