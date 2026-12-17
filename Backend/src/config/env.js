import 'dotenv/config';

const required = ['MONGODB_URI', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required env variable: ${key}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
}

const port = Number(process.env.PORT) || 5000;

export const env = {
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigins: (process.env.CLIENT_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean),
  publicApiUrl: (process.env.PUBLIC_API_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  webUrl: (process.env.WEB_URL || 'http://localhost:5173').replace(/\/$/, ''),
  adminUrl: (process.env.ADMIN_URL || 'http://localhost:5174').replace(/\/$/, ''),
  cronSecret: process.env.CRON_SECRET || '',
  sentryDsn: process.env.SENTRY_DSN || '',
  gcs: {
    bucket: process.env.GCS_BUCKET || '',
    projectId: process.env.GCS_PROJECT_ID || '',
    credentialsBase64: process.env.GCS_CREDENTIALS_BASE64 || '',
    publicBaseUrl: (process.env.GCS_PUBLIC_BASE_URL || '').replace(/\/$/, ''),
  },
  paystack: {
    secretKey: process.env.PAYSTACK_SECRET_KEY || '',
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
    baseUrl: (process.env.PAYSTACK_BASE_URL || 'https://api.paystack.co').replace(/\/$/, ''),
  },
  email: {
    resendApiKey: process.env.RESEND_API_KEY || '',
    from: process.env.EMAIL_FROM || 'HeepHomes <noreply@heephomes.com>',
    support: process.env.SUPPORT_EMAIL || process.env.ADMIN_EMAIL || '',
  },
  sms: {
    hubtelClientId: process.env.HUBTEL_CLIENT_ID || '',
    hubtelClientSecret: process.env.HUBTEL_CLIENT_SECRET || '',
    senderId: process.env.HUBTEL_SENDER_ID || 'HeepHomes',
  },
  fcmServerKey: process.env.FCM_SERVER_KEY || '',
  firebase: {
    webApiKey: process.env.FIREBASE_WEB_API_KEY || '',
    projectId: process.env.FIREBASE_PROJECT_ID || '',
  },
};
