import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AuditLogEntity,
  BarTicketEntity,
  CategoryEntity,
  InventoryTransactionEntity,
  OrderEntity,
  OrderItemEntity,
  PaymentEntity,
  PermissionEntity,
  PrintJobEntity,
  ProductEntity,
  ProductSizeEntity,
  ProductToppingEntity,
  ProfileEntity,
  RoleEntity,
  RolePermissionEntity,
  ShiftEntity,
  ToppingEntity,
  UserRoleEntity,
} from './entities';

export const REGISTERED_ENTITIES = [
  ProfileEntity,
  UserRoleEntity,
  RoleEntity,
  RolePermissionEntity,
  PermissionEntity,
  AuditLogEntity,
  CategoryEntity,
  ProductEntity,
  ProductSizeEntity,
  ToppingEntity,
  ProductToppingEntity,
  ShiftEntity,
  OrderEntity,
  OrderItemEntity,
  PaymentEntity,
  BarTicketEntity,
  PrintJobEntity,
  InventoryTransactionEntity,
];

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        const useSsl = config.get<string>('DB_SSL', 'true') !== 'false';
        const isDev = config.get<string>('NODE_ENV', 'development') === 'development';

        const common = {
          type: 'postgres' as const,
          entities: REGISTERED_ENTITIES,
          autoLoadEntities: true,
          synchronize: false,
          logging: isDev,
          ssl: useSsl ? { rejectUnauthorized: false } : false,
        };

        if (databaseUrl) {
          return {
            ...common,
            url: databaseUrl,
          };
        }

        return {
          ...common,
          host: config.get<string>('DB_HOST', 'localhost'),
          port: Number(config.get<string>('DB_PORT', '5432')),
          username: config.get<string>('DB_USERNAME', 'postgres'),
          password: config.get<string>('DB_PASSWORD', 'postgres'),
          database: config.get<string>('DB_NAME', 'postgres'),
        };
      },
    }),
  ],
})
export class DatabaseModule {}
