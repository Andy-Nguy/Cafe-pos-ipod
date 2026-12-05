import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuthController } from '../auth/auth.controller';
import { AuthService } from '../auth/auth.service';
import { AuditLogsController } from '../audit-logs/audit-logs.controller';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ProfileEntity } from '../database/entities/profile.entity';
import { Public } from '../decorators/public.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { setupSwagger, SWAGGER_BEARER_AUTH_NAME } from './swagger.config';

@ApiTags('Health')
@Public()
@Controller('health')
class StubHealthController {
  @Get()
  @ApiOperation({ summary: 'Health check stub' })
  check() {
    return { status: 'ok' };
  }
}

describe('setupSwagger', () => {
  it('serves OpenAPI JSON publicly at /api/docs-json even when global JwtAuthGuard is active', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-32-chars-xxxxxxxxxxxx' })],
        }),
        PassportModule.register({ defaultStrategy: 'jwt' }),
      ],
      controllers: [AuthController, AuditLogsController, StubHealthController],
      providers: [
        Reflector,
        { provide: JwtService, useValue: {} },
        { provide: AuthService, useValue: {} },
        { provide: AuditLogsService, useValue: {} },
        { provide: getRepositoryToken(ProfileEntity), useValue: {} },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    setupSwagger(app);
    await app.init();

    try {
      const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200);

      expect(res.body.info?.title).toBe('Cafe POS API');
      expect(res.body.components?.securitySchemes?.[SWAGGER_BEARER_AUTH_NAME]).toMatchObject({
        type: 'http',
        scheme: 'bearer',
      });
      expect(res.body.paths).toHaveProperty('/api/v1/auth/login');
      expect(res.body.paths).toHaveProperty('/api/v1/auth/me');
      expect(res.body.paths).toHaveProperty('/api/v1/audit-logs');
      expect(res.body.paths).toHaveProperty('/api/v1/health');
    } finally {
      await app.close();
    }
  });
});
