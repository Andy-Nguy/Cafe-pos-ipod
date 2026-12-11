import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import {
  PermissionEntity,
  ProfileEntity,
  RoleEntity,
  RolePermissionEntity,
  UserRoleEntity,
} from '../database/entities';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProfileEntity,
      RoleEntity,
      UserRoleEntity,
      RolePermissionEntity,
      PermissionEntity,
    ]),
    AuditLogsModule,
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
