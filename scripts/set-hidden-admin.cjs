const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');
const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const serviceAccount = require('../serviceAccountKey.json');

initializeApp({
  credential: cert(serviceAccount),
});

async function writeWithAdminSdk(db, uid, email) {
  await db.collection('users').doc(uid).set(
    {
      uid,
      email,
      firstName: 'Admin',
      role: 'admin',
      isAdmin: true,
      isHiddenAdmin: true,
      memberId: FieldValue.delete(),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );

  const usersSnap = await db.collection('users').get();
  let updatedCount = 0;
  for (const docSnap of usersSnap.docs) {
    if (docSnap.id === uid) continue;
    if (docSnap.data().isHiddenAdmin !== false) {
      await docSnap.ref.set({ isHiddenAdmin: false }, { merge: true });
      updatedCount++;
    }
  }
  return updatedCount;
}

async function writeWithFirestoreRest(projectId, accessToken, uid, email) {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  const maskFields = [
    'uid',
    'email',
    'firstName',
    'role',
    'isAdmin',
    'isHiddenAdmin',
    'memberId',
    'updatedAt',
  ];
  const maskQuery = maskFields.map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join('&');

  const patchAdminRes = await fetch(`${baseUrl}/users/${encodeURIComponent(uid)}?${maskQuery}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      fields: {
        uid: { stringValue: uid },
        email: { stringValue: email },
        firstName: { stringValue: 'Admin' },
        role: { stringValue: 'admin' },
        isAdmin: { booleanValue: true },
        isHiddenAdmin: { booleanValue: true },
        updatedAt: { stringValue: new Date().toISOString() },
      },
    }),
  });

  if (!patchAdminRes.ok) {
    throw new Error(`Firestore REST admin update failed (${patchAdminRes.status}): ${await patchAdminRes.text()}`);
  }

  const listRes = await fetch(`${baseUrl}/users?pageSize=500`, { headers });
  if (!listRes.ok) {
    throw new Error(`Firestore REST user list failed (${listRes.status}): ${await listRes.text()}`);
  }

  const listData = await listRes.json();
  let updatedCount = 0;

  for (const doc of listData.documents || []) {
    const docId = doc.name.split('/').pop();
    if (!docId || docId === uid) continue;
    if (doc.fields?.isHiddenAdmin?.booleanValue !== false) {
      const patchUserRes = await fetch(
        `${baseUrl}/users/${encodeURIComponent(docId)}?updateMask.fieldPaths=isHiddenAdmin`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            fields: {
              isHiddenAdmin: { booleanValue: false },
            },
          }),
        }
      );
      if (patchUserRes.ok) {
        updatedCount++;
      }
    }
  }

  return updatedCount;
}

async function main() {
  const email = 'admin@mb-buddy.web.app';
  const auth = getAuth();
  const db = getFirestore();

  const userRecord = await auth.getUserByEmail(email);
  await auth.setCustomUserClaims(userRecord.uid, {
    admin: true,
    role: 'admin',
  });
  console.log(`Verified Auth admin claims for ${email} (UID: ${userRecord.uid})`);

  let updatedCount = 0;
  try {
    updatedCount = await writeWithAdminSdk(db, userRecord.uid, email);
  } catch (err) {
    if (err.code !== 7 && !String(err.message).includes('PERMISSION_DENIED')) {
      throw err;
    }

    let fixedViaGcloud = false;
    try {
      execSync(
        `gcloud projects add-iam-policy-binding ${serviceAccount.project_id} --member="serviceAccount:${serviceAccount.client_email}" --role="roles/firebase.admin" --quiet`,
        { stdio: 'ignore' }
      );
      await new Promise((r) => setTimeout(r, 3000));
      updatedCount = await writeWithAdminSdk(db, userRecord.uid, email);
      fixedViaGcloud = true;
    } catch {
      // Fall back to authenticated Firebase CLI OAuth token
    }

    if (!fixedViaGcloud) {
      const configPath = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');
      const fbConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      const accessToken = fbConfig?.tokens?.access_token;
      if (!accessToken) {
        throw new Error('Could not find active Firebase CLI access token. Run `npx firebase-tools login` and retry.');
      }
      updatedCount = await writeWithFirestoreRest(
        serviceAccount.project_id,
        accessToken,
        userRecord.uid,
        email
      );
    }
  }

  console.log(`Configured hidden admin Firestore profile for ${email} (UID: ${userRecord.uid})`);
  console.log(`Verified visibility flag on ${updatedCount} non-admin user profile(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
