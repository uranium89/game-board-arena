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
