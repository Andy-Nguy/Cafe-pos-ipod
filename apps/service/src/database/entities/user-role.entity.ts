import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { bigintNumberTransformer } from './bigint.transformer';
import { ProfileEntity } from './profile.entity';
import { RoleEntity } from './role.entity';

@Entity({ name: 'user_roles' })
export class UserRoleEntity {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @PrimaryColumn({
    name: 'role_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  roleId: number;

  @ManyToOne(() => ProfileEntity, (profile) => profile.userRoles, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user?: ProfileEntity;

  @ManyToOne(() => RoleEntity, (role) => role.userRoles, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'role_id' })
  role?: RoleEntity;
}
