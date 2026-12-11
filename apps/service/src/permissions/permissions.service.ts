import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IPermissionInfo } from '@ipos/shared';
import { Repository } from 'typeorm';
import { PermissionEntity } from '../database/entities';

/**
 * Provides read-only access to the system permission catalog.
 */
@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(PermissionEntity)
    private readonly permissionRepo: Repository<PermissionEntity>
  ) {}

  async findAll(): Promise<IPermissionInfo[]> {
    const permissions = await this.permissionRepo.find({
      order: { category: 'ASC', id: 'ASC' },
    });

    return permissions.map((permission) => ({
      id: permission.id,
      code: permission.code,
      displayName: permission.displayName,
      category: permission.category,
      description: permission.description ?? null,
    }));
  }
}
