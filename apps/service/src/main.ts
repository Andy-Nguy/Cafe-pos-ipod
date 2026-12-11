import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { SupabaseClient } from '@supabase/supabase-js';
import cookieParser from 'cookie-parser';
import { DataSource } from 'typeorm';
import { AppModule } from './app.module';
import { setupSwagger, SWAGGER_PATH } from './config/swagger.config';
import { seedPosMenu } from './database/seeds/pos-menu.seed';
import { seedPermissions, seedSuperAdmin } from './database/seeds/rbac.seed';
import { SUPABASE_ADMIN_CLIENT } from './supabase/supabase.module';

async function runBootstrapSeeds(
  app: Awaited<ReturnType<typeof NestFactory.create>>,
  config: ConfigService,
  logger: Logger
): Promise<void> {
  if (config.get<string>('SEED_ON_BOOT', 'true') === 'false') {
    logger.log('RBAC bootstrap seeding disabled via SEED_ON_BOOT=false.');
    return;
  }

  const dataSource = app.get(DataSource);
  const supabaseAdmin = app.get<SupabaseClient>(SUPABASE_ADMIN_CLIENT);
  const superAdminEmail = config.get<string>('SUPER_ADMIN_EMAIL')?.trim();
  const superAdminPassword = config.get<string>('SUPER_ADMIN_PASSWORD');

  try {
    await seedPermissions(dataSource);
    logger.log('RBAC permissions and system roles synchronized.');

    await seedPosMenu(dataSource);
    logger.log('POS menu master data synchronized.');

    if (superAdminEmail && superAdminPassword) {
      await seedSuperAdmin(
        dataSource,
        supabaseAdmin,
        superAdminEmail,
        superAdminPassword
      );
      logger.log(`Super admin account verified for ${superAdminEmail}.`);
    } else {
      logger.warn(
        'Skipping super_admin seed: SUPER_ADMIN_EMAIL or SUPER_ADMIN_PASSWORD is not configured.'
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn(
      `RBAC bootstrap seed skipped (apply Sprint 1 SQL schema before seeding): ${message}`
    );
  }
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());

  const frontendUrl = config.get<string>('FRONTEND_URL', 'http://localhost:5173');
  app.enableCors({
    origin: frontendUrl.split(',').map((origin) => origin.trim()),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );

  const isSwaggerEnabled =
    config.get<string>('NODE_ENV', 'development') !== 'production' ||
    config.get<string>('ENABLE_SWAGGER') === 'true';
  if (isSwaggerEnabled) {
    setupSwagger(app);
  }

  await app.init();
  await runBootstrapSeeds(app, config, logger);

  const port = Number(config.get<string>('PORT', '3000'));
  await app.listen(port);
  logger.log(`Cafe POS Backend is running at http://localhost:${port}/api/v1`);
  if (isSwaggerEnabled) {
    logger.log(`Swagger UI is available at http://localhost:${port}/${SWAGGER_PATH}`);
  }
}

bootstrap();
