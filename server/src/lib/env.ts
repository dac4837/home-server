// Helpers for reading environment variables (see config.ts for what is read).

export type Env = Record<string, string | undefined>

export function requiredEnv(env: Env, name: string): string {
  const value = env[name]?.trim()
  if (!value) throw new Error(`Missing required environment variable ${name} (see .env.example)`)
  return value
}

export function numberEnv(env: Env, name: string, fallback: number): number {
  const value = Number(env[name])
  return env[name] !== undefined && Number.isFinite(value) ? value : fallback
}

/** Comma-separated list, e.g. `a@x.com, b@y.com`. */
export function listEnv(env: Env, name: string): string[] {
  return requiredEnv(env, name)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}
