const fs = require('fs');
const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

const email = process.env.ADMIN_EMAIL || 'admin@mb-buddy.web.app';
const password = process.env.ADMIN_PASSWORD;

if (!password || password.length < 8) {
  console.error('Error: Provide ADMIN_PASSWORD (at least 8 characters).');
  process.exit(1);
}

const keyPath = './serviceAccountKey.json';
if (!fs.existsSync(keyPath)) {
  console.error('Error: Missing ./serviceAccountKey.json in mb-buddy directory.');
  console.error('Download it from Firebase Console -> Project Settings -> Service accounts -> Generate new private key.');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
initializeApp({
  credential: cert(serviceAccount),
});

const auth = getAuth();

async function main() {
  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(email);
    userRecord = await auth.updateUser(userRecord.uid, {
      password,
      emailVerified: true,
      displayName: 'MB Buddy Admin',
    });
    console.log('Updated existing admin user:', userRecord.uid);
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      userRecord = await auth.createUser({
        email,
        password,
        emailVerified: true,
        displayName: 'MB Buddy Admin',
      });
      console.log('Created native admin user:', userRecord.uid);
    } else {
      throw err;
    }
  }

  await auth.setCustomUserClaims(userRecord.uid, {
    admin: true,
    role: 'admin',
  });

  console.log(`Successfully granted admin custom claims to ${email} (UID: ${userRecord.uid})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
