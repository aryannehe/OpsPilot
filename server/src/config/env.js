require('dotenv').config({ quiet: true });

const env = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/opspilot',
  jwtSecret: process.env.JWT_SECRET || 'dev_only_secret_change_me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'dev_only_secret_change_me') {
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = env;
