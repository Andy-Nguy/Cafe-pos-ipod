import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { IJwtPayload, TokenTypeEnum } from '@ipos/shared';
import { ExtractJwt, Strategy } from 'passport-jwt';

export interface IValidatedJwtUser {
  userId: string;
  email: string;
  tokenVersion: number;
}

/**
 * Validates Bearer access JWTs and maps the claims to a lightweight identity object.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  validate(payload: IJwtPayload): IValidatedJwtUser {
    if (!payload || payload.tokenType !== TokenTypeEnum.ACCESS || !payload.sub) {
      throw new UnauthorizedException('Token không hợp lệ');
    }

    return {
      userId: payload.sub,
      email: payload.email,
      tokenVersion: payload.tokenVersion,
    };
  }
}
