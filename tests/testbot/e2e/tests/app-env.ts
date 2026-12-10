// Addresses and sign-in for the tests in this package, read only from the environment.
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: set it to run these tests`);
  return value;
}

export function appUrl(): string {
  return requireEnv("SKYRAMP_TEST_BASE_URL").replace(/\/$/, "");
}

export function apiHeaders(): Record<string, string> {
  const token = process.env.SKYRAMP_TEST_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function uniqueName(prefix: string, length?: number): string {
  const base = `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return length === undefined ? base : base.padEnd(length, "x").slice(0, length);
}
