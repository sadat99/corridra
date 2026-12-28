import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { twoFactor } from 'better-auth/plugins';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import type { Pool } from '@corridra/db';
import * as schema from '@corridra/db/schema';
import type { PasswordRecoveryMail } from './recovery-mail';
export interface IdentityProvider {
  getSession(headers: Headers): Promise<{ token: string; userId: string; name: string } | null>;
  revokeSession(headers: Headers, token: string): Promise<void>;
}
export function createIdentity(options: {
  pool: Pool;
  secret: string;
  baseURL: string;
  basePath?: string;
  sendPasswordRecovery?: (message: PasswordRecoveryMail) => Promise<void>;
}) {
  if (options.secret.length < 32)
    throw new Error('Identity secret must contain at least 32 characters');
  const db = drizzle(options.pool, { schema });
  // `whenUnread` is the answer for a switch that exists but cannot be read just now. Each caller picks its safe side.
  // A database without the module has no function (42883): the code is required, as before the module existed.
  const authenticatorRequired = async (whenUnread = true) => {
    try {
      const result = await options.pool.query<{ required: boolean }>(
        'SELECT identity.authenticator_required() AS required',
      );
      return result.rows[0]?.required !== false;
    } catch (error) {
      return (error as { code?: string }).code === '42883' || whenUnread;
    }
  };
  // ADR-100: the database switch decides whether a password sign-in is followed by the authenticator code. The second
  // instance differs only by not asking for it. A database without the switch, or one that cannot be read, keeps asking.
  const build = (askForCode: boolean) =>
    betterAuth({
      logger: { disabled: true },
      appName: 'Corridra',
      baseURL: options.baseURL,
      basePath: options.basePath ?? '/api/auth',
      secret: options.secret,
      trustedOrigins: [new URL(options.baseURL).origin],
      database: drizzleAdapter(db, { provider: 'pg', schema }),
      emailAndPassword: {
        enabled: true,
        disableSignUp: true,
        minPasswordLength: 14,
        maxPasswordLength: 128,
        resetPasswordTokenExpiresIn: 1800,
        revokeSessionsOnPasswordReset: true,
        ...(options.sendPasswordRecovery
          ? {
              sendResetPassword: async ({
                user,
                url,
              }: {
                user: { id: string; email: string };
                url: string;
              }) => {
                const eligible = await options.pool.query(
                  'SELECT p.id FROM identity.principal p JOIN identity."user" u ON u.id=p.identity_id WHERE u.id=$1 AND u."emailVerified"=true AND p.disabled_at IS NULL',
                  [user.id],
                );
                if (eligible.rowCount)
                  await options.sendPasswordRecovery!({ email: user.email, url });
              },
            }
          : {}),
      },
      session: {
        expiresIn: 86400,
        updateAge: 3600,
        freshAge: 300,
        cookieCache: { enabled: false },
      },
      rateLimit: {
        enabled: true,
        storage: 'database',
        window: 60,
        max: 60,
        customRules: {
          '/sign-in/email': { window: 60, max: 5 },
          '/two-factor/*': { window: 60, max: 5 },
          '/request-password-reset': { window: 60, max: 5 },
          '/reset-password': { window: 60, max: 5 },
        },
      },
      advanced: {
        useSecureCookies: new URL(options.baseURL).protocol === 'https:',
        defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      },
      plugins: askForCode
        ? [
            twoFactor({
              issuer: 'Corridra',
              skipVerificationOnEnable: false,
              accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: 900 },
            }),
          ]
        : [],
      hooks: {
        // ADR-100: while the code is not asked for, a password alone must not be able to read, replace or remove an
        // authenticator that is already enrolled, or it would still work after the switch is turned back on.
        // First enrolment stays possible.
        before: createAuthMiddleware(async (ctx) => {
          const guarded = [
            '/two-factor/enable',
            '/two-factor/disable',
            '/two-factor/get-totp-uri',
            '/two-factor/generate-backup-codes',
          ];
          if (!guarded.includes(ctx.path)) return;
          // Signed out gets the endpoint's own answer, so the setting is not readable from outside.
          const session = await getSessionFromCtx(ctx);
          if (!session) return;
          if (ctx.path === '/two-factor/enable' && session.user.twoFactorEnabled !== true) return;
          if (await authenticatorRequired(false)) return;
          throw new APIError('FORBIDDEN', {
            message: 'The authenticator cannot be changed while it is switched off',
          });
        }),
        after: createAuthMiddleware(async (ctx) => {
          if (ctx.path !== '/two-factor/verify-totp') return;
          const result = z
            .object({ token: z.string(), user: z.object({ id: z.string() }) })
            .safeParse(ctx.context.returned);
          if (!result.success) return;
          const token = ctx.context.newSession?.session.token ?? result.data.token;
          await options.pool.query(
            `INSERT INTO identity.assurance(session_id,verified_at,method)
    SELECT s.id,now(),'totp' FROM identity.session s JOIN identity."user" u ON u.id=s."userId"
    JOIN identity."twoFactor" t ON t."userId"=u.id
    WHERE s.token=$1 AND u.id=$2 AND u."twoFactorEnabled"=true AND t.verified=true AND s."expiresAt">now()
    ON CONFLICT(session_id) DO UPDATE SET verified_at=EXCLUDED.verified_at,method=EXCLUDED.method
    WHERE identity.assurance.method<>'waived'`,
            [token, result.data.user.id],
          );
        }),
      },
    });
  const auth = build(true);
  const passwordOnly = build(false);
  const provider: IdentityProvider = {
    async getSession(headers) {
      const s = await auth.api.getSession({ headers });
      return s ? { token: s.session.token, userId: s.user.id, name: s.user.name } : null;
    },
    async revokeSession(headers, token) {
      await auth.api.revokeSession({ headers, body: { token } });
    },
  };
  const handler = async (request: Request) => {
    const path = new URL(request.url).pathname;
    const recoveryPath =
      path.startsWith((options.basePath ?? '/api/auth') + '/reset-password') ||
      path === (options.basePath ?? '/api/auth') + '/request-password-reset';
    if (recoveryPath && !options.sendPasswordRecovery)
      return Response.json(
        { error: 'Operator recovery is unavailable' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    if (
      request.method === 'POST' &&
      request.headers.get('origin') !== new URL(options.baseURL).origin
    )
      return Response.json(
        { error: 'Request origin is not allowed' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    if (request.method === 'POST' && path.endsWith('/request-password-reset')) {
      const body = await request
        .clone()
        .json()
        .catch(() => null);
      if (body?.redirectTo !== new URL('/operator/reset-password', options.baseURL).href)
        return Response.json(
          { error: 'Recovery destination is not allowed' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } },
        );
    }
    const base = options.basePath ?? '/api/auth';
    if (path === base + '/sign-in/email' && !(await authenticatorRequired()))
      return passwordOnly.handler(request);
    return auth.handler(request);
  };
  return { auth, provider, handler };
}
