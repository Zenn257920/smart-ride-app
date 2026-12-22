/** Env needed by scripts/create-admin.ts. The password is never logged. */
export interface AdminAccountEnv {
  email: string;
  password: string;
}

/**
 * Read ADMIN_EMAIL + ADMIN_PASSWORD from the environment.
 *
 * - No defaults containing real values: either var unset/empty throws
 *   a usage error and the caller must create nothing.
 * - The email is normalised (trim + lowercase, the same as Better Auth
 *   and the OTP routes) so `Admin@Example.com` and `admin@example.com`
 *   can never become two different accounts.
 * - The password is returned untouched and must never be printed.
 */
export function parseAdminEnv(env: Record<string, string | undefined>): AdminAccountEnv {
  const rawEmail = (env.ADMIN_EMAIL ?? "").trim();
  const password = env.ADMIN_PASSWORD ?? "";
  if (!rawEmail || !password) {
    throw new Error(
      "Usage: ADMIN_EMAIL=<email> ADMIN_PASSWORD=<password> npx tsx scripts/create-admin.ts\n" +
        "Both ADMIN_EMAIL and ADMIN_PASSWORD must be set in the environment. Nothing was created.",
    );
  }
  const email = rawEmail.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`ADMIN_EMAIL is not a valid email address: ${email}`);
  }
  if (password.length < 6) {
    throw new Error(
      "ADMIN_PASSWORD must be at least 6 characters (Better Auth minimum).",
    );
  }
  return { email, password };
}
