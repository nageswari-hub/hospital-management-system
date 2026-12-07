import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { seedAllData } from './seedData.js';

async function main() {
  await connectDatabase();
  await seedAllData();
  await disconnectDatabase();
}

main().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
