import * as admin from 'firebase-admin';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

// Load environment variables
dotenv.config();

// Initialize Firebase Admin if not already initialized
if (!admin.apps.length) {
  try {
    // Try service account file first
    const serviceAccountPath = path.join(__dirname, '../service-account.json');
    if (fs.existsSync(serviceAccountPath)) {
      console.log('🔑 Using service account file...');
      const serviceAccount = JSON.parse(
        fs.readFileSync(serviceAccountPath, 'utf8'),
      );
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    }
    // Try environment variables (production setup)
    else if (
      process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_PRIVATE_KEY &&
      process.env.FIREBASE_CLIENT_EMAIL
    ) {
      console.log('🔑 Using environment variables...');
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        }),
      });
    } else {
      throw new Error(
        'Firebase credentials not found. Please provide either:\n' +
          '1. service-account.json file in api directory\n' +
          '2. Environment variables: FIREBASE_PROJECT_ID, FIREBASE_PRIVATE_KEY, FIREBASE_CLIENT_EMAIL',
      );
    }

    console.log('✅ Firebase Admin initialized successfully');
  } catch (error) {
    console.error('❌ Error initializing Firebase Admin:', error);
    process.exit(1);
  }
}

const db = admin.firestore();

/**
 * Backfills a missing `order` field on vision-board-items docs.
 *
 * findAll() orders by `.orderBy('order', 'asc')` — Firestore silently
 * excludes any document missing that field from the result set entirely, so
 * items created before vision-board.service.ts#create() started defaulting
 * `order` are invisible in the UI even though the document itself still
 * exists. This assigns each affected item the next available order within
 * its own user's set, oldest-created first.
 */
async function migrateVisionBoardOrder() {
  console.log('🚀 Starting Vision Board order field migration...');

  try {
    const snapshot = await db.collection('vision-board-items').get();
    console.log(`📊 Found ${snapshot.docs.length} vision board items to check`);

    const byUser = new Map<
      string,
      { id: string; data: FirebaseFirestore.DocumentData }[]
    >();
    for (const doc of snapshot.docs) {
      const data = doc.data();
      const userId = data.userId as string;
      if (!byUser.has(userId)) byUser.set(userId, []);
      byUser.get(userId)!.push({ id: doc.id, data });
    }

    let updated = 0;
    let skipped = 0;
    const batch = db.batch();

    for (const [userId, items] of byUser) {
      const withOrder = items.filter((i) => typeof i.data.order === 'number');
      const withoutOrder = items.filter(
        (i) => typeof i.data.order !== 'number',
      );

      if (withoutOrder.length === 0) {
        skipped += items.length;
        continue;
      }

      let nextOrder = withOrder.length
        ? Math.max(...withOrder.map((i) => i.data.order as number)) + 1
        : 0;

      // Oldest-created first, so items keep the order they would have had
      // if `order` had been assigned correctly at creation time.
      withoutOrder.sort((a, b) => {
        const aTime = a.data.createdAt?.toMillis?.() ?? 0;
        const bTime = b.data.createdAt?.toMillis?.() ?? 0;
        return aTime - bTime;
      });

      for (const item of withoutOrder) {
        const docRef = db.collection('vision-board-items').doc(item.id);
        batch.update(docRef, {
          order: nextOrder,
          updatedAt: new Date().toISOString(),
        });
        console.log(
          `🔢 Setting order ${nextOrder} for item "${item.data.title}" (${item.id}, user ${userId})`,
        );
        nextOrder++;
        updated++;
      }
      skipped += withOrder.length;
    }

    if (updated > 0) {
      console.log(`💾 Committing batch update for ${updated} items...`);
      await batch.commit();
      console.log('✅ Batch update completed successfully!');
    }

    console.log('\n📈 Migration Summary:');
    console.log(`   Updated: ${updated} items`);
    console.log(`   Skipped: ${skipped} items`);
    console.log(`   Total processed: ${updated + skipped} items`);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

migrateVisionBoardOrder()
  .then(() => {
    console.log('🏁 Migration script finished.');
    process.exit(0);
  })
  .catch((error) => {
    console.error('💥 Migration script failed:', error);
    process.exit(1);
  });
