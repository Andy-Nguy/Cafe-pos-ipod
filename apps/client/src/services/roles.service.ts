import type {
  ICreateRoleDto,
  IPermissionInfo,
  IRoleDetail,
  IUpdateRoleDto,
  PermissionCodeEnum,
} from '@ipos/shared';
import { apiClient } from './api.service';

export const rolesApi = {
  async getPermissions(): Promise<IPermissionInfo[]> {
    const { data } = await apiClient.get<IPermissionInfo[]>('/permissions');
    return data;
  },

  async findAll(): Promise<IRoleDetail[]> {
    const { data } = await apiClient.get<IRoleDetail[]>('/roles');
    return data;
  },

  async create(dto: ICreateRoleDto): Promise<IRoleDetail> {
    const { data } = await apiClient.post<IRoleDetail>('/roles', dto);
    return data;
  },

  async update(id: number, dto: IUpdateRoleDto): Promise<IRoleDetail> {
    const { data } = await apiClient.patch<IRoleDetail>(`/roles/${id}`, dto);
    return data;
  },

  async remove(id: number): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(
      `/roles/${id}`
    );
    return data;
  },

  async assignPermissions(
    id: number,
    permissionCodes: PermissionCodeEnum[]
  ): Promise<IRoleDetail> {
    const { data } = await apiClient.put<IRoleDetail>(
      `/roles/${id}/permissions`,
      { permissionCodes }
    );
    return data;
  },

  async assignMembers(id: number, userIds: string[]): Promise<IRoleDetail> {
    const { data } = await apiClient.put<IRoleDetail>(`/roles/${id}/members`, {
      userIds,
    });
    return data;
  },
};
