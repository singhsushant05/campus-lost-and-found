const path = require('path');
const express = require('express');
const cors = require('cors');
const { PORT, dbProvider, storageProvider, isCloudConfigured } = require('./src/config');
const authRoutes = require('./src/routes/auth');
const itemsRoutes = require('./src/routes/items');

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));
  app.use(express.static(path.join(process.cwd(), 'public')));

  app.get('/api/health', (_req, res) => {
    const dbLabel =
      dbProvider === 'postgres'
        ? 'PostgreSQL (Amazon RDS)'
        : dbProvider === 'supabase'
          ? 'Supabase PostgreSQL'
          : 'Local SQLite';
    const storageLabel =
      storageProvider === 's3'
        ? 'Amazon S3'
        : storageProvider === 'supabase'
          ? 'Supabase Object Storage'
          : 'Local Disk (/uploads)';

    res.json({
      status: 'ok',
      mode: isCloudConfigured ? 'cloud' : 'local',
      dbProvider,
      storageProvider,
      database: dbLabel,
      storage: storageLabel,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/items', itemsRoutes);

  app.use((err, _req, res, _next) => {
    const status = err.status || 400;
    res.status(status).json({
      error: err.message || 'An unexpected error occurred.',
    });
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(PORT, () => {
    console.log(
      `Campus Lost & Found running at http://localhost:${PORT} (Cloud: ${dbProvider === 'postgres' && storageProvider === 's3' ? 'AWS RDS + S3' : dbProvider === 'supabase' ? 'Supabase' : 'Local fallback mode'})`
    );
  });
}

module.exports = { createApp };
