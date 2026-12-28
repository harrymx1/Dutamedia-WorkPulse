import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordHasherService } from './services/password-hasher.service';
import { TokenService } from './services/token.service';
import { AuthGuard } from './guards/auth.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { RolesGuard } from './guards/roles.guard';
import { resolveJwtSecret } from '../common/config/production-env.validator';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: resolveJwtSecret(process.env),
        signOptions: { expiresIn: '24h' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordHasherService,
    TokenService,
    AuthGuard,
    CsrfGuard,
    RolesGuard,
  ],
  exports: [
    AuthService,
    PasswordHasherService,
    TokenService,
    AuthGuard,
    CsrfGuard,
    RolesGuard,
  ],
})
export class AuthModule {}

