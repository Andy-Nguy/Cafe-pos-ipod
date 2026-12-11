const REQUIRED_ENV_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_KEY',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
] as const;

function hasNonEmptyString(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validates required environment variables on NestJS bootstrap.
 */
export function validateEnv(
  config: Record<string, unknown>
): Record<string, unknown> {
  const missing: string[] = [];

  for (const key of REQUIRED_ENV_KEYS) {
    if (!hasNonEmptyString(config[key])) {
      missing.push(key);
    }
  }

  if (
    !hasNonEmptyString(config['DATABASE_URL']) &&
    !hasNonEmptyString(config['DB_HOST'])
  ) {
    missing.push('DATABASE_URL (or DB_HOST)');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`
    );
  }

  return config;
}
