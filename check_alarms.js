const admin = require('firebase-admin');

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function run() {
  const docRef = db.collection('alarms').doc('user_device');
  const snap = await docRef.get();

  if (!snap.exists) return;
  const data = snap.data();

  if (!data.sent && data.triggerAt <= Date.now()) {
    await admin.messaging().send({
      token: data.token,
      notification: {
        title: data.title,
        body: data.body
      },
      apns: {
        payload: {
          aps: {
            sound: 'default'
          }
        }
      }
    });
    await docRef.update({ sent: true });
    console.log('Push erfolgreich gesendet!');
  } else {
    console.log('Noch kein Alarm fällig.');
  }
}

run().catch(console.error);
