// Temporary read-only diagnostic: reports sanitized Preview DB connection identity.
// It never executes SQL and never returns credentials or connection strings.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  const candidates = [
    ['NEON2_POSTGRES_URL', process.env.NEON2_POSTGRES_URL],
    ['NEON2_DATABASE_URL', process.env.NEON2_DATABASE_URL],
    ['POSTGRES_URL', process.env.POSTGRES_URL],
    ['DATABASE_URL', process.env.DATABASE_URL],
  ];
  const selected = candidates.find(([, value]) => typeof value === 'string' && value.length > 0);

  if (!selected) {
    return res.status(200).json({
      ok: false,
      configured: false,
      vercelEnvironment: process.env.VERCEL_ENV || null,
      gitBranch: process.env.VERCEL_GIT_COMMIT_REF || null,
    });
  }

  try {
    const parsed = new URL(selected[1]);
    const databasePath = parsed.pathname.startsWith('/') ? parsed.pathname.slice(1) : parsed.pathname;
    return res.status(200).json({
      ok: true,
      configured: true,
      selectedVariable: selected[0],
      host: parsed.hostname,
      database: databasePath || null,
      vercelEnvironment: process.env.VERCEL_ENV || null,
      gitBranch: process.env.VERCEL_GIT_COMMIT_REF || null,
      neonBranch: process.env.NEON_BRANCH || null,
      neonBranchId: process.env.NEON_BRANCH_ID || null,
    });
  } catch {
    return res.status(200).json({
      ok: false,
      configured: true,
      selectedVariable: selected[0],
      parseableConnectionUrl: false,
      vercelEnvironment: process.env.VERCEL_ENV || null,
      gitBranch: process.env.VERCEL_GIT_COMMIT_REF || null,
    });
  }
}