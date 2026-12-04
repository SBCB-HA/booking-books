import { Module } from '@nestjs/common';
import { fileURLToPath } from 'node:url';
import { MailModule, FileMailTransport, SmtpTransport } from '@nestjs/mail';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { User } from '../users/entities/user.entity.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { PasswordResetService } from './password-reset.service.js';
import { JwtAuthGuard } from './guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles/roles.guard.js';
import { GmailService } from './gmail.service.js';
@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 5, blockDuration: 60_000 }],
      errorMessage: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau 60 giây.',
    }),
    TypeOrmModule.forFeature([User, PasswordResetToken]),
    MailModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const smtpUrl = config.get<string>('SMTP_URL');
        const from = config.get<string>('MAIL_FROM');
        const frontendUrl = config.get<string>('FRONTEND_URL');
        const gmailConfigured = [
          'GMAIL_CLIENT_ID',
          'GMAIL_CLIENT_SECRET',
          'GMAIL_REFRESH_TOKEN',
          'GMAIL_USER',
        ].every((key) => Boolean(config.get<string>(key)));

        if (
          config.get<string>('NODE_ENV') === 'production' &&
          (!gmailConfigured || !frontendUrl)
        ) {
          throw new Error(
            'Production cần Gmail API credentials và FRONTEND_URL',
          );
        }
        return {
          transport: smtpUrl
            ? new SmtpTransport({ url: smtpUrl })
            : new FileMailTransport({
              directory: fileURLToPath(new URL('../../var/mail/', import.meta.url)),
            }),
          from: from || 'Roomly <no-reply@roomly.local>',
          retry: false,
        };
      },
    }),

    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: '30m',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordResetService, JwtAuthGuard, RolesGuard, GmailService],
  exports: [JwtModule, TypeOrmModule, JwtAuthGuard, RolesGuard],
})
export class AuthModule { }