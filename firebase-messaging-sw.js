importScripts('https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js');
importScripts('https://www.gstatic.com/firebasejs/8.10.1/firebase-messaging.js');

// تفعيل SW الجديد فورًا
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

firebase.initializeApp({
  apiKey: "AIzaSyCH0YSVkk4jJWQVV1bmFb_BdLX_ftas7FI",
  authDomain: "belahasana404.firebaseapp.com",
  projectId: "belahasana404",
  storageBucket: "belahasana404.firebasestorage.app",
  messagingSenderId: "94753126610",
  appId: "1:94753126610:web:01464959716de83989950b",
  measurementId: "G-VKB3R3QDH2"
});

const messaging = firebase.messaging();

messaging.setBackgroundMessageHandler((payload) => {
  const notificationTitle = payload.notification?.title || "عاجل - بلا حصانة 404";
  const notificationOptions = {
    body: payload.notification?.body || "اضغط لقراءة التفاصيل",
    icon: '/BelaHasana404/icon.png',
    badge: '/BelaHasana404/icon.png',
    vibrate: [200, 100, 200],
    requireInteraction: true,
    data: {
      url: payload.data?.url || 'https://leb-tube.github.io/BelaHasana404/'
    }
  };

  return self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || 'https://leb-tube.github.io/BelaHasana404/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let client of windowClients) {
        if (client.url === targetUrl && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
