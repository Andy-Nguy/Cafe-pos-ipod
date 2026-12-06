import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { IUserProfile } from '@ipos/shared';
import type { CookieOptions, Request, Response } from 'express';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CurrentUser, IRequestUser } from '../decorators/current-user.decorator';
import { Public } from '../decorators/public.decorator';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';

const REFRESH_COOKIE_NAME = 'refreshToken';
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_COOKIE_PATH = '/api/v1/auth';

type RequestWithCookies = Request & {
  cookies?: Record<string, string | undefined>;
};

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập bằng Email & Mật khẩu' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ): Promise<{ accessToken: string; user: IUserProfile }> {
    const { accessToken, refreshToken, user } = await this.authService.login(
      dto,
      req.ip ?? null
    );
    this.setRefreshCookie(res, refreshToken);
    return { accessToken, user };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('refreshToken')
  @ApiOperation({ summary: 'Làm mới Access Token bằng HttpOnly Refresh Cookie' })
  async refresh(
    @Req() req: RequestWithCookies,
    @Res({ passthrough: true }) res: Response
  ): Promise<{ accessToken: string; user: IUserProfile }> {
    const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const {
      accessToken,
      refreshToken: rotatedRefreshToken,
      user,
    } = await this.authService.refresh(refreshToken);
    this.setRefreshCookie(res, rotatedRefreshToken);
    return { accessToken, user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
  @ApiOperation({ summary: 'Đăng xuất và xóa HttpOnly Refresh Cookie' })
  logout(@Res({ passthrough: true }) res: Response): { message: string } {
    this.clearRefreshCookie(res);
    return { message: 'Đăng xuất thành công' };
  }

  @Get('me')
  @ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
  @ApiOperation({ summary: 'Lấy thông tin người dùng, roles và permissions hiện tại' })
  me(@CurrentUser() user: IRequestUser): Promise<IUserProfile> {
    return this.authService.getMe(user.userId);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
  @ApiOperation({ summary: 'Nhân viên tự đổi mật khẩu và xoay vòng phiên đăng nhập' })
  async changePassword(
    @CurrentUser() user: IRequestUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ): Promise<{ accessToken: string; user: IUserProfile }> {
    const {
      accessToken,
      refreshToken,
      user: updatedUser,
    } = await this.authService.changePassword(user, dto, req.ip ?? null);
    this.setRefreshCookie(res, refreshToken);
    return { accessToken, user: updatedUser };
  }

  private getRefreshCookieOptions(): CookieOptions {
    const isProd =
      this.configService.get<string>('NODE_ENV') === 'production';

    return {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'strict',
      path: REFRESH_COOKIE_PATH,
    };
  }

  private setRefreshCookie(res: Response, refreshToken: string): void {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      ...this.getRefreshCookieOptions(),
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, this.getRefreshCookieOptions());
  }
}
