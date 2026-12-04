import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { bigintNumberTransformer } from './bigint.transformer';
import { PermissionEntity } from './permission.entity';
import { RoleEntity } from './role.entity';

@Entity({ name: 'role_permissions' })
@Unique('uq_role_permissions_role_permission', ['roleId', 'permissionId'])
export class RolePermissionEntity {
  @PrimaryColumn({
    type: 'bigint',
    generated: 'identity',
    generatedIdentity: 'ALWAYS',
    transformer: bigintNumberTransformer,
  })
  id: number;

  @Column({
    name: 'role_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  roleId: number;

  @Column({
    name: 'permission_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  permissionId: number;

  @ManyToOne(() => RoleEntity, (role) => role.rolePermissions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'role_id' })
  role?: RoleEntity;

  @ManyToOne(
    () => PermissionEntity,
    (permission) => permission.rolePermissions,
    {
      onDelete: 'CASCADE',
    }
  )
  @JoinColumn({ name: 'permission_id' })
  permission?: PermissionEntity;
}
