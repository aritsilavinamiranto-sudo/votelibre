import {
  Body, CanActivate, Controller, ExecutionContext, ForbiddenException,
  Global, HttpCode, Injectable, Module, Post, Res, UseGuards,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { IsString, Length } from 'class-validator';
import { DataSource } from 'typeorm';
import * as argon2 from 'argon2';
import { config } from '../config';
import { ApiError } from '../common/errors';
import { AuditService } from '../audit/audit.module';
import { Fonctionnaire } from '../database/entities';

const COOKIE = 'vl_token';
const TTL_S = 8 * 3600;

export interface AuthUser {
  sub: string;
  name: string;
  role: 'admin' | 'super_admin';
}

export class LoginDto {
  @IsString() @Length(1, 60) username: string;
  @IsString() @Length(1, 200) password: string;
}

@Injectable()
export class AuthService {
  private dummy: Promise<string>;

  constructor(
    private ds: DataSource,
    private jwt: JwtService,
    private audit: AuditService,
  ) {
    this.dummy = argon2.hash('dummy-password', { type: argon2.argon2id });
  }

  async login(username: string, password: string) {
    const f = await this.ds.getRepository(Fonctionnaire).findOne({
      where: { username },
    });

    const hash = f?.passwordHash ?? await this.dummy;
    const ok = await argon2.verify(hash, password).catch(() => false);

    if (
      !f ||
      !f.isActive ||
      !f.passwordHash ||
      !['admin', 'super_admin'].includes(f.role) ||
      !ok
    ) {
      await this.audit.record('LOGIN_FAIL', {
        detail: `utilisateur=${username.slice(0, 60)}`,
      });
      throw new ApiError('INVALID_CREDENTIALS', 401);
    }

    await this.audit.record('LOGIN', { actor: f.nuiHash });

    const user: AuthUser = {
      sub: f.nuiHash,
      name: f.nom,
      role: f.role as AuthUser['role'],
    };

    const token = await this.jwt.signAsync(user, { expiresIn: TTL_S });
    const initials = f.nom
      .split(/\s+/)
      .map(w => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    return {
      token,
      user: {
        name: f.nom,
        role: f.role,
    poste: f.poste ?? (f.role === 'super_admin' ? 'Super Administrateur' : 'Organisateur'),
        initials,
      },
    };
  }
}

/** Vérifie le JWT et revérifie le compte en base à chaque requête. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private ds: DataSource,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const authorization: string | undefined = req.headers.authorization;
    const token = authorization?.startsWith('Bearer ')
      ? authorization.slice(7)
      : req.cookies?.[COOKIE];

    if (!token) {
      throw new ApiError('UNAUTHORIZED', 401);
    }

    try {
      const payload = await this.jwt.verifyAsync<AuthUser>(token);

      if (
        !payload.sub ||
        !['admin', 'super_admin'].includes(payload.role)
      ) {
        throw new Error('Invalid token role');
      }

      const account = await this.ds.getRepository(Fonctionnaire).findOne({
        where: { nuiHash: payload.sub },
      });

      if (
        !account ||
        !account.isActive ||
        account.role !== payload.role
      ) {
        throw new Error('Inactive account or changed role');
      }

      req.user = {
        sub: account.nuiHash,
        name: account.nom,
        role: account.role,
      } satisfies AuthUser;

      return true;
    } catch {
      throw new ApiError('UNAUTHORIZED', 401);
    }
  }
}

/** Réservé aux administrateurs ordinaires. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private authGuard: AuthGuard) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    await this.authGuard.canActivate(ctx);
    const req = ctx.switchToHttp().getRequest();

    if (req.user?.role !== 'admin') {
      throw new ForbiddenException('Accès réservé aux administrateurs.');
    }

    return true;
  }
}

/** Réservé au Super Administrateur. */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(private authGuard: AuthGuard) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    await this.authGuard.canActivate(ctx);
    const req = ctx.switchToHttp().getRequest();

    if (req.user?.role !== 'super_admin') {
      throw new ForbiddenException('Accès réservé au Super Administrateur.');
    }

    return true;
  }
}

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: any,
  ) {
    const result = await this.auth.login(dto.username, dto.password);

    res.cookie(COOKIE, result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      maxAge: TTL_S * 1000,
      path: '/api/v1',
    });

    return result;
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: any) {
    res.clearCookie(COOKIE, { path: '/api/v1' });
  }
}

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({ secret: config.jwtSecret }),
    }),
  ],
  providers: [
    AuthService,
    AuthGuard,
    AdminGuard,
    SuperAdminGuard,
  ],
  controllers: [AuthController],
  exports: [
    AuthGuard,
    AdminGuard,
    SuperAdminGuard,
    JwtModule,
  ],
})
export class AuthModule {}
