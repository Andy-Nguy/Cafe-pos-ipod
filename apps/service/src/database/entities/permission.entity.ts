import { Column, Entity, OneToMany, PrimaryColumn } from 'typeorm';
import { bigintNumberTransformer } from './bigint.transformer';
import { RolePermissionEntity } from './role-permission.entity';

@Entity({ name: 'permissions' })
export class PermissionEntity {
  @PrimaryColumn({
    type: 'bigint',
    generated: 'identity',
    generatedIdentity: 'ALWAYS',
    transformer: bigintNumberTransformer,
  })
  id: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  code: string;

  @Column({ name: 'display_name', type: 'varchar', length: 150 })
  displayName: string;

  @Column({ type: 'varchar', length: 100 })
  category: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @OneToMany(
    () => RolePermissionEntity,
    (rolePermission) => rolePermission.permission
  )
  rolePermissions?: RolePermissionEntity[];
}
