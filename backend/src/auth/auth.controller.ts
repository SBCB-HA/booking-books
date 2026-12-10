import { Controller, Get, Body, Post, HttpCode, Res, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { RegisterDTO } from './dto/register.dto.js';
import { LoginDTO } from './dto/login.dto.js';
import { ConfigService } from '@nestjs/config';
import { JwtAuthGuard } from './guards/jwt-auth/jwt-auth.guard.js';
import type { AuthenticatedRequest } from './guards/jwt-auth/jwt-auth.guard.js';
import type { Response } from 'express';
import {
   ApiOperation,
   ApiCreatedResponse,
   ApiOkResponse,
   ApiBadRequestResponse,
   ApiUnauthorizedResponse,
   ApiConflictResponse,
   ApiTooManyRequestsResponse,
   ApiCookieAuth,
   ApiTags,
} from '@nestjs/swagger';

import {
   UserResponseDTO,
   LoginResponseDTO,
   LogoutResponseDTO,
} from './dto/auth-response.dto.js';
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
   constructor(private readonly authService: AuthService,
      private readonly configService: ConfigService,
      private readonly passwordReset: PasswordResetService,
   ) { }
   @Post('register')
   @ApiOperation({ summary: 'Đăng ký tài khoản CUSTOMER' })
   @ApiCreatedResponse({
      description: 'Đăng ký thành công',
      type: UserResponseDTO,
   })
   @ApiBadRequestResponse({
      description: 'Dữ liệu không hợp lệ',
   })
   @ApiConflictResponse({
      description: 'Email đã được đăng ký',
   })
   register(@Body() dto: RegisterDTO) {
      return this.authService.register(dto);
   }
   @Post('forgot-password')
   @UseGuards(ThrottlerGuard)
   @HttpCode(200)
   @ApiOperation({ summary: 'Gửi liên kết đặt lại mật khẩu (nếu tài khoản tồn tại)' })
   @ApiOkResponse({ description: 'Luôn trả cùng thông báo để không lộ tài khoản' })
   @ApiTooManyRequestsResponse({ description: 'Vượt giới hạn yêu cầu' })
   forgotPassword(@Body() dto: ForgotPasswordDto) {
      return this.passwordReset.requestReset(dto);
   }

   @Post('reset-password')
   @UseGuards(ThrottlerGuard)
   @HttpCode(200)
   @ApiOperation({ summary: 'Đặt lại mật khẩu bằng token dùng một lần' })
   @ApiOkResponse({ description: 'Đặt lại mật khẩu thành công' })
   @ApiBadRequestResponse({ description: 'Token không hợp lệ, đã dùng hoặc hết hạn' })
   @ApiTooManyRequestsResponse({ description: 'Vượt giới hạn yêu cầu' })
   resetPassword(@Body() dto: ResetPasswordDto) {
      return this.passwordReset.resetPassword(dto);
   }

   @Post('login')
   @UseGuards(ThrottlerGuard)
   @HttpCode(200)
   @ApiOperation({
      summary: 'Đăng nhập',
      description: 'Lưu JWT vào cookie HttpOnly access_token trong 30 phút. Mỗi IP tối đa 5 yêu cầu đăng nhập trong 60 giây, tính cả thành công và thất bại. Vượt mức sẽ bị chặn 60 giây.',
   })
   @ApiOkResponse({
      description: 'Đăng nhập thành công, trả thông tin user',
      type: LoginResponseDTO,
   })
   @ApiBadRequestResponse({
      description: 'Dữ liệu không hợp lệ',
   })
   @ApiUnauthorizedResponse({
      description: 'Sai email, mật khẩu hoặc tài khoản bị khóa',
   })
   @HttpCode(200)
   @ApiTooManyRequestsResponse({
      description: 'Vượt giới hạn đăng nhập. Xem header Retry-After để biết số giây cần chờ.',
   })
   async login(@Body() dto: LoginDTO,
      @Res({ passthrough: true }) respone: Response) {

      const result = await this.authService.login(dto);

      respone.cookie('access_token', result.accessToken, {
         httpOnly: true,
         secure: this.configService.get<string>('NODE_ENV') === 'production',
         sameSite: 'lax',
         path: '/',
         maxAge: 30 * 60 * 1000, // 30p
      });
      return {
         user: result.user,
      };
   }
   @Get('me')
   @UseGuards(JwtAuthGuard)
   @ApiCookieAuth()
   @ApiOperation({ summary: 'Lấy thông tin tài khoản đang đăng nhập' })
   @ApiOkResponse({ type: UserResponseDTO })
   @ApiUnauthorizedResponse({
      description: 'Chưa đăng nhập, token không hợp lệ hoặc tài khoản không hoạt động',
   })
   @UseGuards(JwtAuthGuard)
   getProfile(@Req() request: AuthenticatedRequest) {
      return this.authService.getProfile(request.user!.sub);

   }
   @Post('logout')
   @UseGuards(JwtAuthGuard)
   @ApiCookieAuth()
   @HttpCode(200)
   @ApiOperation({ summary: 'Đăng xuất khỏi tất cả thiết bị và xóa cookie đăng nhập' })
   @ApiOkResponse({
      description: 'Đã thu hồi các phiên cũ và xóa cookie access_token',
      type: LogoutResponseDTO,
   })
   @ApiUnauthorizedResponse({ description: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' })
   async logout(
      @Req() request: AuthenticatedRequest,
      @Res({ passthrough: true }) response: Response,
   ) {
      await this.authService.logoutAll(request.user!.sub);
      response.clearCookie('access_token', {
         httpOnly: true,
         secure: this.configService.get<string>('NODE_ENV') === 'production',
         sameSite: 'lax',
         path: '/',
      });

      return {
         message: 'Đăng xuất thành công',
      };
   }
}
