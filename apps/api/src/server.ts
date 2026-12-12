import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { assertSafeProductionConfig, env } from './config/env.js';
import { seedIfEmpty } from './seed/seedData.js';

async function bootstrap() {
  assertSafeProductionConfig();
  await connectDatabase();
  await seedIfEmpty();

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[API] MedCore HMS listening on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Startup Error]', err);
  process.exit(1);
});
