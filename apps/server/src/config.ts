import { z } from 'zod';

const DatabaseUrlSchema = z
  .string()
  .trim()
  .min(1, 'DATABASE_URL must not be empty when set')
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:';
      } catch {
        return false;
      }
    },
    { message: 'DATABASE_URL must be a valid postgres:// or postgresql:// URL' },
  );

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_VERSION: z.string().trim().min(1).default('0.2.0'),
  DATABASE_URL: DatabaseUrlSchema.optional(),
  GUEST_TOKEN_SECRET: z
    .string()
    .trim()
    .min(16, 'GUEST_TOKEN_SECRET must be at least 16 characters')
    .default('development-only-guest-secret-change-me'),
  GUEST_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(31_536_000).default(86_400),
  WS_MAX_MESSAGE_BYTES: z.coerce.number().int().min(1024).max(1_048_576).default(65_536),
  WS_HEARTBEAT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),
});

export type ServerConfig = z.infer<typeof EnvSchema>;

export class ConfigValidationError extends Error {
  public readonly issues: readonly z.ZodIssue[];

  constructor(issues: readonly z.ZodIssue[]) {
    const details = issues
      .map((issue) => {
        const path = issue.path.length > 0 ? issue.path.join('.') : 'env';
        return `  - ${path}: ${issue.message}`;
      })
      .join('\n');
    super(`Invalid server environment configuration:\n${details}`);
    this.name = 'ConfigValidationError';
    this.issues = issues;
  }
}

export function parseEnv(env: Record<string, string | undefined>): ServerConfig {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    throw new ConfigValidationError(result.error.issues);
  }
  return result.data;
}

export function loadConfig(): ServerConfig {
  return parseEnv(process.env);
}
