const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');

(async () => {
  try {
    await connectDB(env.mongoUri);
    console.log('MongoDB connected');
    app.listen(env.port, () => console.log(`OpsPilot API listening on :${env.port}`));
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
})();
