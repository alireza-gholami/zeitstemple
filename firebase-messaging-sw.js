const SW_CDN = "https://www.gstatic.com" + "/firebasejs/10.12.2/";
importScripts(SW_CDN + "firebase-app-compat.js");
importScripts(SW_CDN + "firebase-messaging-compat.js");



firebase.initializeApp({
  apiKey: "AIzaSyCPlKBDegtq933d8kimnj77f6Sh0QI7G1Q",
  authDomain: "zeiterfassung-74f56.firebaseapp.com",
  projectId: "zeiterfassung-74f56",
  storageBucket: "zeiterfassung-74f56.firebasestorage.app",
  messagingSenderId: "770904285227",
  appId: "1:770904285227:web:fefc66d6ce50e1fe2e0a6e"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || 'Zeiterfassung';
  const options = {
    body: payload.notification?.body || 'Pausenzeit beachten!',
    icon: './icon.svg'
  };
  self.registration.showNotification(title, options);
});
