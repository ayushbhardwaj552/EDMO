import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

async function bootstrap() {
  try {
    await connectDB(env.mongoUri);
    const safeMongoHost = env.mongoUri.replace(/\/\/[^@]+@/, '//***:***@');
    console.log(`Connected to MongoDB at ${safeMongoHost}`);

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`EDMO 360 API running on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to start EDMO 360 API:', err.message);
    process.exit(1);
  }
}

bootstrap();
