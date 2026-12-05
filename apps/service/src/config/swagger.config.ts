import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const SWAGGER_PATH = 'api/docs';
export const SWAGGER_BEARER_AUTH_NAME = 'access-token';

/**
 * Configures OpenAPI/Swagger documentation and UI for the Cafe POS backend.
 */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Cafe POS API')
    .setDescription(
      'Tài liệu OpenAPI cho hệ thống Cafe POS (Authentication, RBAC & Vận hành cửa hàng)'
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Nhập Access Token nhận từ POST /api/v1/auth/login',
      },
      SWAGGER_BEARER_AUTH_NAME
    )
    .addCookieAuth('refreshToken', {
      type: 'apiKey',
      in: 'cookie',
      name: 'refreshToken',
      description: 'HttpOnly Refresh Token cookie dùng cho /api/v1/auth/refresh',
    })
    .build();

  SwaggerModule.setup(
    SWAGGER_PATH,
    app,
    () => SwaggerModule.createDocument(app, config),
    {
      swaggerOptions: {
        persistAuthorization: true,
        withCredentials: true,
      },
    }
  );
}
