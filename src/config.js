require('dotenv').config();

const DATABASE_URL = (process.env.DATABASE_URL || '').trim();
const DATABASE_SSL = (process.env.DATABASE_SSL || '').trim().toLowerCase();

const AWS_REGION = (process.env.AWS_REGION || '').trim();
const AWS_ACCESS_KEY_ID = (process.env.AWS_ACCESS_KEY_ID || '').trim();
const AWS_SECRET_ACCESS_KEY = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();
const AWS_S3_BUCKET = (process.env.AWS_S3_BUCKET || '').trim();

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_BUCKET = (process.env.SUPABASE_BUCKET || 'item-images').trim();

const isPostgresConfigured = Boolean(DATABASE_URL);
const isS3Configured = Boolean(
  AWS_REGION && AWS_ACCESS_KEY_ID && AWS_SECRET_ACCESS_KEY && AWS_S3_BUCKET
);
const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

const dbProvider = isPostgresConfigured
  ? 'postgres'
  : isSupabaseConfigured
    ? 'supabase'
    : 'sqlite';

const storageProvider = isS3Configured
  ? 's3'
  : isSupabaseConfigured
    ? 'supabase'
    : 'local';

const isCloudConfigured = dbProvider !== 'sqlite' || storageProvider !== 'local';

module.exports = {
  PORT: Number(process.env.PORT) || 3000,
  JWT_SECRET: process.env.JWT_SECRET || 'dev-campus-lost-found-secret-change-in-prod',
  DATABASE_URL,
  DATABASE_SSL:
    DATABASE_SSL === 'true' ||
    (DATABASE_SSL !== 'false' && DATABASE_URL.includes('rds.amazonaws.com')),
  AWS_REGION,
  AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY,
  AWS_S3_BUCKET,
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_BUCKET,
  dbProvider,
  storageProvider,
  isCloudConfigured,
};
