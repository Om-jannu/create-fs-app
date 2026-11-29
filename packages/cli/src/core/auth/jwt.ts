/**
 * JWT auth scaffolding for generated backends (NestJS and Express).
 *
 * Generated code never trusts the request: POST /auth/login verifies the
 * credentials against AUTH_USER_EMAIL / AUTH_USER_PASSWORD_HASH (scrypt, via
 * node:crypto), and the backend refuses to start without JWT_SECRET.
 */

import fs from 'fs/promises';
import path from 'path';
import { Logger } from '../../utils/logger.js';

/** Backends that get JWT auth. Keep in sync with scripts/e2e-templates.mjs. */
export const AUTH_SUPPORT = ['nest.js', 'express'] as const;
export type AuthBackend = (typeof AUTH_SUPPORT)[number];

export function supportsAuth(backend: string | undefined): backend is AuthBackend {
  return (AUTH_SUPPORT as readonly string[]).includes(backend ?? '');
}

interface AuthPlan {
  /** Files written, relative to the project root. */
  files: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

// ── Shared sources ────────────────────────────────────────────────────────────

const CREDENTIALS_TS = `import { scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

// Async scrypt: hashing does not block the event loop on every login attempt
const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthTokenPayload {
  sub: string;
  email: string;
}

/** Read JWT_SECRET; the backend must not start without it. */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set. Add it to apps/backend/.env (e.g. openssl rand -hex 32).');
  }
  return secret;
}

/**
 * Check an email/password pair against AUTH_USER_EMAIL and
 * AUTH_USER_PASSWORD_HASH ("scrypt:<saltHex>:<hashHex>", created with
 * \`npm run auth:hash-password -- <password>\`). Resolves to null when they do not match.
 *
 * Replace this with a lookup in your users table when you add real accounts.
 */
export async function verifyCredentials(email: string, password: string): Promise<AuthUser | null> {
  const userEmail = process.env.AUTH_USER_EMAIL?.trim().toLowerCase();
  const stored = process.env.AUTH_USER_PASSWORD_HASH?.trim();
  if (!userEmail || !stored) return null;

  const [scheme, saltHex, hashHex] = stored.split(':');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return null;

  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length === 0) return null;
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length);
  const passwordOk = timingSafeEqual(actual, expected);

  if (!passwordOk || email.trim().toLowerCase() !== userEmail) return null;
  return { id: userEmail, email: userEmail };
}
`;

const HASH_PASSWORD_MJS = `#!/usr/bin/env node
// Prints a value for AUTH_USER_PASSWORD_HASH.
// Usage: npm run auth:hash-password -- <password>
import { randomBytes, scryptSync } from 'node:crypto';

const password = process.argv.slice(2).find((arg) => arg !== '--');
if (!password) {
  console.error('Usage: npm run auth:hash-password -- <password>');
  process.exit(1);
}

const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64);
console.log(\`scrypt:\${salt.toString('hex')}:\${hash.toString('hex')}\`);
`;

// ── NestJS ────────────────────────────────────────────────────────────────────

const NEST_AUTH_MODULE = `import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { getJwtSecret } from './credentials';

@Module({
  imports: [
    JwtModule.register({
      secret: getJwtSecret(),
      signOptions: { expiresIn: '7d', algorithm: 'HS256' },
      verifyOptions: { algorithms: ['HS256'] },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard],
  exports: [AuthService, JwtAuthGuard, JwtModule],
})
export class AuthModule {}
`;

const NEST_AUTH_SERVICE = `import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthTokenPayload, verifyCredentials } from './credentials';

@Injectable()
export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  async login(email: string, password: string): Promise<{ access_token: string }> {
    const user = await verifyCredentials(email, password);
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const payload: AuthTokenPayload = { sub: user.id, email: user.email };
    return { access_token: await this.jwtService.signAsync(payload) };
  }
}
`;

const NEST_JWT_GUARD = `import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { AuthTokenPayload } from './credentials';

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

/** Requires "Authorization: Bearer <token>"; sets request.user. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) {
      throw new UnauthorizedException('Missing Authorization header');
    }
    try {
      request.user = await this.jwtService.verifyAsync<AuthTokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    return true;
  }
}
`;

const NEST_AUTH_CONTROLLER = `import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { AuthenticatedRequest } from './jwt-auth.guard';

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  password!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Stricter than the default limit: every attempt costs one scrypt hash.
  // Applied by the global ThrottlerGuard in app.module.ts.
  @Post('login')
  @Throttle({
    default: {
      limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
      ttl: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60_000,
    },
  })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and receive a JWT' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Return the user from the JWT' })
  me(@Req() req: AuthenticatedRequest) {
    return { user: req.user };
  }
}
`;

// ── Express ───────────────────────────────────────────────────────────────────

const EXPRESS_JWT = `import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { AuthTokenPayload, getJwtSecret } from './credentials';

// Read at startup: the backend does not start without JWT_SECRET
const JWT_SECRET = getJwtSecret();

export function signToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d', algorithm: 'HS256' });
}

/** Throws when the token is invalid, expired, or has an unexpected payload. */
export function verifyToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || typeof decoded.email !== 'string') {
    throw new Error('Invalid token payload');
  }
  return { sub: decoded.sub, email: decoded.email };
}

/** Requires "Authorization: Bearer <token>"; sets res.locals.user. */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    res.status(401).json({ message: 'Missing Authorization header' });
    return;
  }
  try {
    res.locals.user = verifyToken(token);
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}
`;

const EXPRESS_ROUTES = `import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { verifyCredentials } from '../auth/credentials';
import { requireAuth, signToken } from '../auth/jwt';

export const authRouter = Router();

const LoginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

// Stricter than the app-wide limit: every attempt costs one scrypt hash
const loginLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60_000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
  standardHeaders: 'draft-6',
  legacyHeaders: false,
  message: { message: 'Too many login attempts, please try again later.' },
});

// Express 4 does not catch rejected promises: pass errors to the error handler
authRouter.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = LoginSchema.parse(req.body);
    const user = await verifyCredentials(email, password);
    if (!user) {
      res.status(401).json({ message: 'Invalid email or password' });
      return;
    }
    res.json({ access_token: signToken({ sub: user.id, email: user.email }) });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, (_req, res) => {
  res.json({ user: res.locals.user });
});
`;

// ── Plans ─────────────────────────────────────────────────────────────────────

const SHARED_FILES = {
  'apps/backend/scripts/hash-password.mjs': HASH_PASSWORD_MJS,
};

function planFor(backend: AuthBackend): AuthPlan {
  if (backend === 'nest.js') {
    return {
      files: {
        'apps/backend/src/auth/credentials.ts':     CREDENTIALS_TS,
        'apps/backend/src/auth/auth.module.ts':     NEST_AUTH_MODULE,
        'apps/backend/src/auth/auth.service.ts':    NEST_AUTH_SERVICE,
        'apps/backend/src/auth/auth.controller.ts': NEST_AUTH_CONTROLLER,
        'apps/backend/src/auth/jwt-auth.guard.ts':  NEST_JWT_GUARD,
        ...SHARED_FILES,
      },
      // The official templates already have @nestjs/throttler; the login route's @Throttle needs it
      dependencies: { '@nestjs/jwt': '^11.0.2', '@nestjs/throttler': '^6.8.0' },
      devDependencies: {},
    };
  }
  return {
    files: {
      'apps/backend/src/auth/credentials.ts': CREDENTIALS_TS,
      'apps/backend/src/auth/jwt.ts':         EXPRESS_JWT,
      'apps/backend/src/routes/auth.ts':      EXPRESS_ROUTES,
      ...SHARED_FILES,
    },
    // The official templates already have express-rate-limit; the login limiter needs it
    dependencies: { 'express-rate-limit': '^8.7.5', jsonwebtoken: '^9.0.2' },
    devDependencies: { '@types/jsonwebtoken': '^9.0.7' },
  };
}

const ENV_BLOCK = `
# JWT auth (see README "Authentication")
JWT_SECRET=
AUTH_USER_EMAIL=
AUTH_USER_PASSWORD_HASH=
# POST /auth/login: attempts per client IP per window
AUTH_RATE_LIMIT_MAX=5
AUTH_RATE_LIMIT_WINDOW_MS=900000
`;

/** Files generateJwtAuth writes, relative to the project root. */
export function jwtFiles(backend: AuthBackend): string[] {
  return Object.keys(planFor(backend).files);
}

/** What generateJwtAuth changes, for --dry-run. */
export function describeJwtAuth(backend: AuthBackend): string[] {
  const plan = planFor(backend);
  const deps = { ...plan.dependencies, ...plan.devDependencies };
  const wiring = backend === 'nest.js' ? 'apps/backend/src/app.module.ts' : 'apps/backend/src/app.ts';
  return [
    `Add JWT auth files: ${Object.keys(plan.files).join(', ')}`,
    `Add backend dependencies: ${Object.entries(deps).map(([n, v]) => `${n}@${v}`).join(', ')}`,
    `Wire /auth routes into ${wiring}`,
    'Rate limit POST /auth/login to 5 attempts per 15 minutes per client IP (AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_MS)',
    'Add JWT_SECRET, AUTH_USER_EMAIL, AUTH_USER_PASSWORD_HASH, AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_MS to apps/backend/.env.example',
    'Append an "Authentication" section to README.md',
  ];
}

// ── Generation ────────────────────────────────────────────────────────────────

async function readIfExists(file: string): Promise<string | null> {
  try {
    return await fs.readFile(file, 'utf-8');
  } catch {
    return null;
  }
}

/** Insert an import after the last top-level import statement. */
function addImport(source: string, importLine: string): string {
  const matches = [...source.matchAll(/^import [^;]+;\n/gm)];
  const last = matches.at(-1);
  if (!last || last.index === undefined) return `${importLine}\n${source}`;
  const at = last.index + last[0].length;
  return source.slice(0, at) + importLine + '\n' + source.slice(at);
}

async function wireNest(targetDir: string): Promise<void> {
  const file = path.join(targetDir, 'apps', 'backend', 'src', 'app.module.ts');
  const source = await readIfExists(file);
  if (source === null || !/imports:\s*\[/.test(source)) {
    Logger.warn('Could not find the imports array in apps/backend/src/app.module.ts; add AuthModule there yourself.');
    return;
  }
  if (source.includes('AuthModule')) return;
  let next = addImport(source, "import { AuthModule } from './auth/auth.module';");
  next = next.replace(/imports:\s*\[/, 'imports: [AuthModule, ');
  await fs.writeFile(file, next);
  if (!source.includes('ThrottlerGuard')) {
    Logger.warn('apps/backend/src/app.module.ts does not register ThrottlerGuard, so POST /auth/login is not rate limited; add ThrottlerModule and a global ThrottlerGuard (@nestjs/throttler).');
  }
}

async function wireExpress(targetDir: string): Promise<void> {
  const file = path.join(targetDir, 'apps', 'backend', 'src', 'app.ts');
  const source = await readIfExists(file);
  const errorHandlerLine = /^app\.use\(errorHandler\);$/m;
  if (source === null || !errorHandlerLine.test(source)) {
    Logger.warn("Could not find app.use(errorHandler) in apps/backend/src/app.ts; add app.use('/auth', authRouter) yourself.");
    return;
  }
  if (source.includes('authRouter')) return;
  let next = addImport(source, "import { authRouter } from './routes/auth';");
  next = next.replace(errorHandlerLine, "app.use('/auth', authRouter);\napp.use(errorHandler);");
  await fs.writeFile(file, next);
}

async function updateBackendPackage(targetDir: string, plan: AuthPlan): Promise<void> {
  const file = path.join(targetDir, 'apps', 'backend', 'package.json');
  const raw = await readIfExists(file);
  if (raw === null) return;
  const pkg = JSON.parse(raw) as {
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  pkg.scripts = { ...pkg.scripts, 'auth:hash-password': 'node scripts/hash-password.mjs' };
  pkg.dependencies = { ...pkg.dependencies, ...plan.dependencies };
  if (Object.keys(plan.devDependencies).length > 0) {
    pkg.devDependencies = { ...pkg.devDependencies, ...plan.devDependencies };
  }
  await fs.writeFile(file, JSON.stringify(pkg, null, 2) + '\n');
}

async function updateEnvExample(targetDir: string): Promise<void> {
  const file = path.join(targetDir, 'apps', 'backend', '.env.example');
  const env = await readIfExists(file);
  if (env === null) {
    await fs.writeFile(file, ENV_BLOCK.trimStart());
    return;
  }
  if (env.includes('JWT_SECRET')) return;
  await fs.writeFile(file, env.replace(/\n*$/, '\n') + ENV_BLOCK);
}

function readmeSection(backend: AuthBackend, pm: string): string {
  const credentialsFile = 'apps/backend/src/auth/credentials.ts';
  const guard = backend === 'nest.js'
    ? 'Protect your own routes with `@UseGuards(JwtAuthGuard)` from `apps/backend/src/auth/jwt-auth.guard.ts`.'
    : 'Protect your own routes with the `requireAuth` middleware from `apps/backend/src/auth/jwt.ts`.';
  const loginLimit = backend === 'nest.js'
    ? 'with `@Throttle()` from `@nestjs/throttler` in `apps/backend/src/auth/auth.controller.ts` (applied by the global `ThrottlerGuard`)'
    : 'with its own `express-rate-limit` limiter in `apps/backend/src/routes/auth.ts`';
  return `
## Authentication

The backend includes JWT authentication: \`POST /auth/login\` returns a token, \`GET /auth/me\` requires it.

1. Set \`JWT_SECRET\` in \`apps/backend/.env\`, for example with \`openssl rand -hex 32\`. The backend does not start without it.
2. Set \`AUTH_USER_EMAIL\`, then create the password hash and put the printed value in \`AUTH_USER_PASSWORD_HASH\`:
   \`\`\`bash
   cd apps/backend && ${pm} run auth:hash-password -- 'your-password'
   \`\`\`
3. Log in and call the protected route:
   \`\`\`bash
   curl -s -X POST http://localhost:3001/auth/login -H 'content-type: application/json' \\
     -d '{"email":"you@example.com","password":"your-password"}'
   curl -s http://localhost:3001/auth/me -H "Authorization: Bearer <access_token>"
   \`\`\`

Every login attempt costs one scrypt hash, so \`POST /auth/login\` has a stricter rate limit than the rest of the API, by default 5 attempts per 15 minutes per client IP, set ${loginLimit}. Over the limit the backend answers \`429 Too Many Requests\` with \`Retry-After\`. Change the limit with \`AUTH_RATE_LIMIT_MAX\` and \`AUTH_RATE_LIMIT_WINDOW_MS\` (milliseconds) in \`apps/backend/.env\`. The limit counts every attempt, successful or not, and the client IP is resolved as described in "Rate limiting" (set \`TRUST_PROXY\` behind a proxy).

${guard} \`verifyCredentials()\` in \`${credentialsFile}\` checks the single user from the environment; replace it with a lookup in your users table (store scrypt or bcrypt hashes, never plain passwords) when you add real accounts.
`;
}

async function appendReadme(targetDir: string, backend: AuthBackend, pm: string): Promise<void> {
  const file = path.join(targetDir, 'README.md');
  const readme = await readIfExists(file);
  if (readme === null || readme.includes('## Authentication')) return;
  await fs.writeFile(file, readme.replace(/\n*$/, '\n') + readmeSection(backend, pm));
}

/** Add JWT auth to the backend of a scaffolded official/contributed template. */
export async function generateJwtAuth(targetDir: string, backend: AuthBackend, packageManager: string): Promise<void> {
  const plan = planFor(backend);

  for (const [relative, content] of Object.entries(plan.files)) {
    const file = path.join(targetDir, relative);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content);
  }

  await updateBackendPackage(targetDir, plan);
  await updateEnvExample(targetDir);

  if (backend === 'nest.js') {
    await wireNest(targetDir);
  } else {
    await wireExpress(targetDir);
  }

  await appendReadme(targetDir, backend, packageManager);
}
