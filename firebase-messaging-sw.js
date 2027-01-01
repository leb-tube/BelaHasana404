importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

const firebaseConfig = {
  apiKey: "AIzaSyCH0YSVkk4jJWQVV1bmFb_BdLX_ftas7FI",
  authDomain: "belahasana404.firebaseapp.com",
  projectId: "belahasana404",
  storageBucket: "belahasana404.firebasestorage.app",
  messagingSenderId: "94753126610",
  appId: "1:94753126610:web:01464959716de83989950b",
  measurementId: "G-VKB3R3QDH2"
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notificationTitle = payload.notification?.title || "عاجل - بلا حصانة 404";
  const notificationOptions = {
    body: payload.notification?.body || "اضغط لقراءة التفاصيل",
    icon: './logo.png',
    data: {
      url: payload.data?.url || 'https://github.io'
    }
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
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
