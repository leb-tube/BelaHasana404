importScripts('https://gstatic.com');
importScripts('https://gstatic.com');

firebase.initializeApp({
  apiKey: "AIzaSyCH0YSVkk4jJWQVV1bmFb_BdLX_ftas7FI",
  authDomain: "firebaseapp.com",
  projectId: "belahasana404",
  storageBucket: "belahasana404.firebasestorage.app",
  messagingSenderId: "94753126610",
  appId: "1:94753126610:web:01464959716de83989950b",
  measurementId: "G-VKB3R3QDH2"
});

const messaging = firebase.messaging();

// الدالة الصحيحة لإصدار Firebase 8.10.1 عند إغلاق الموقع
messaging.setBackgroundMessageHandler((payload) => {
  const notificationTitle = payload.notification?.title || "عاجل - بلا حصانة 404";
  const notificationOptions = {
    body: payload.notification?.body || "اضغط لقراءة التفاصيل",
    icon: './icon.png',
    badge: './icon.png',
    vibrate: [200, 100, 200],
    requireInteraction: true,
    data: {
      url: payload.data?.url || 'https://github.io'
    }
  };

  return self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || 'https://github.io';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let client of windowClients) {
        if (client.url === targetUrl && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
