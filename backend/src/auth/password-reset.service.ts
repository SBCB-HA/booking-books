import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Mailer } from '@nestjs/mail';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';

import { User } from '../users/entities/user.entity.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { GmailService } from './gmail.service.js';
const RESET_TTL_MS = 15 * 60 * 1000;
const SALT_ROUNDS = 12;
const INVALID_LINK = 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn';
const REQUEST_MESSAGE =
  'Nếu email tồn tại và tài khoản đang hoạt động, bạn sẽ nhận được liên kết đặt lại mật khẩu.';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(PasswordResetToken)
    private readonly tokens: Repository<PasswordResetToken>,
    private readonly dataSource: DataSource,
    private readonly mailer: Mailer,
    private readonly config: ConfigService,
    private readonly gmailService: GmailService,
  ) { }

  async requestReset(dto: ForgotPasswordDto) {
    const user = await this.users.findOne({
      where: { email: dto.email.trim().toLowerCase(), isActive: true },
      select: { id: true, email: true, tokenVersion: true },
    });

    if (!user) return { message: REQUEST_MESSAGE };

    const rawToken = randomBytes(32).toString('hex');
    const reset = this.tokens.create({
      id: randomUUID(),
      userId: user.id,
      tokenHash: this.hashToken(rawToken),
      tokenVersion: user.tokenVersion,
      expiresAt: new Date(Date.now() + RESET_TTL_MS),
      usedAt: null,
    });
    await this.tokens.save(reset);

    const frontendUrl = this.config.get<string>('FRONTEND_URL') || 'http://localhost:5173';
    const link = new URL('/reset-password', frontendUrl);
    link.hash = 'token=' + rawToken;

    try {
      const mailOptions = {
        to: user.email,
        subject: 'Đặt lại mật khẩu Roomly',
        text:
          'Bạn đã yêu cầu đặt lại mật khẩu Roomly. Mở liên kết sau trong 15 phút:\n' +
          link.toString() +
          '\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.',
      };

      if (this.config.get<string>('NODE_ENV') === 'production') {
        await this.gmailService.send(mailOptions);
      } else {
        await this.mailer.send(mailOptions);
      }
    } catch (error) {
      await this.tokens.delete({ id: reset.id });
      this.logger.error(
        'Không gửi được email đặt lại mật khẩu',
        error instanceof Error ? error.stack : String(error),
      );
    }

    return { message: REQUEST_MESSAGE };
  }

  async resetPassword(dto: ResetPasswordDto) {
    if (Buffer.byteLength(dto.password, 'utf8') > 72) {
      throw new BadRequestException('Mật khẩu quá dài, vui lòng chọn mật khẩu ngắn hơn');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    const tokenHash = this.hashToken(dto.token.toLowerCase());

    await this.dataSource.transaction(async (manager) => {
      const tokenRepository = manager.getRepository(PasswordResetToken);
      const token = await tokenRepository
        .createQueryBuilder('reset')
        .setLock('pessimistic_write')
        .where('reset.tokenHash = :tokenHash', { tokenHash })
        .getOne();

      if (!token || token.usedAt || token.expiresAt.getTime() <= Date.now()) {
        throw new BadRequestException(INVALID_LINK);
      }

      const userRepository = manager.getRepository(User);
      const user = await userRepository
        .createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :id', { id: token.userId })
        .getOne();

      if (!user || !user.isActive || user.tokenVersion !== token.tokenVersion) {
        throw new BadRequestException(INVALID_LINK);
      }

      const updated = await userRepository.update(
        { id: user.id, tokenVersion: user.tokenVersion },
        {
          passwordHash,
          tokenVersion: user.tokenVersion + 1,
          updatedAt: new Date(),
        },
      );
      if (updated.affected !== 1) throw new BadRequestException(INVALID_LINK);
      await tokenRepository.update(
        { id: token.id },
        { usedAt: new Date() },
      );
    });

    return { message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.' };
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
