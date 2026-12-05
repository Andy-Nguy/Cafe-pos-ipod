import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { AuthModule } from '../auth/auth.module';
import {
  SUPABASE_ADMIN_CLIENT,
  SUPABASE_AUTH_CLIENT,
} from '../supabase/supabase.module';
import {
  AuditLogEntity,
  PermissionEntity,
  ProfileEntity,
  RoleEntity,
  RolePermissionEntity,
  UserRoleEntity,
} from './entities';
import { REGISTERED_ENTITIES } from './database.module';

describe('DatabaseModule & TypeORM entity metadata', () => {
  it('registers all 6 database entities in REGISTERED_ENTITIES', () => {
    expect(REGISTERED_ENTITIES).toEqual(
      expect.arrayContaining([
        ProfileEntity,
        UserRoleEntity,
        RoleEntity,
        RolePermissionEntity,
        PermissionEntity,
        AuditLogEntity,
      ])
    );
    expect(REGISTERED_ENTITIES).toHaveLength(6);
  });

  it('builds all TypeORM entity metadatas and inverse relations without errors', async () => {
    const dataSource = new DataSource({
      type: 'postgres',
      entities: [
        ProfileEntity,
        UserRoleEntity,
        RoleEntity,
        RolePermissionEntity,
        PermissionEntity,
        AuditLogEntity,
      ],
    });

    await expect(dataSource.buildMetadatas()).resolves.toBeUndefined();

    expect(dataSource.entityMetadatas).toHaveLength(6);

    const profileMeta = dataSource.getMetadata(ProfileEntity);
    expect(profileMeta.relations.map((rel) => rel.propertyName)).toContain(
      'userRoles'
    );

    const userRoleMeta = dataSource.getMetadata(UserRoleEntity);
    expect(userRoleMeta.relations.map((rel) => rel.propertyName)).toEqual(
      expect.arrayContaining(['user', 'role'])
    );

    const roleMeta = dataSource.getMetadata(RoleEntity);
    expect(roleMeta.relations.map((rel) => rel.propertyName)).toEqual(
      expect.arrayContaining(['userRoles', 'rolePermissions'])
    );

    const rolePermMeta = dataSource.getMetadata(RolePermissionEntity);
    expect(rolePermMeta.relations.map((rel) => rel.propertyName)).toEqual(
      expect.arrayContaining(['role', 'permission'])
    );

    const permMeta = dataSource.getMetadata(PermissionEntity);
    expect(permMeta.relations.map((rel) => rel.propertyName)).toContain(
      'rolePermissions'
    );

    const auditLogMeta = dataSource.getMetadata(AuditLogEntity);
    expect(auditLogMeta.relations.map((rel) => rel.propertyName)).toContain(
      'actor'
    );
  });

  it('compiles AppModule and AuthModule with all 6 entity repositories resolved', async () => {
    const originalEnv = process.env;
    process.env = {
      ...originalEnv,
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_KEY: 'service-key',
      JWT_SECRET: 'test-access-secret-key-min-32-chars!!',
      JWT_REFRESH_SECRET: 'test-refresh-secret-key-min-32-chars!',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/postgres',
    };

    const realDataSource = new DataSource({
      type: 'postgres',
      entities: REGISTERED_ENTITIES,
    });
    await realDataSource.buildMetadatas();

    try {
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(getDataSourceToken())
        .useValue(realDataSource)
        .overrideProvider(SUPABASE_ADMIN_CLIENT)
        .useValue({ auth: { admin: {} } })
        .overrideProvider(SUPABASE_AUTH_CLIENT)
        .useValue({ auth: {} })
        .compile();

      expect(moduleRef.get(AuthModule)).toBeInstanceOf(AuthModule);
      for (const entity of REGISTERED_ENTITIES) {
        expect(moduleRef.get(getRepositoryToken(entity))).toBeInstanceOf(
          Repository
        );
      }

      await moduleRef.close();
    } finally {
      process.env = originalEnv;
    }
  });
});
