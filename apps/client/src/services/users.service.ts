import type {
  AccountStatusEnum,
  ICreateUserDto,
  IPaginatedResponse,
  IUpdateUserDto,
  IUserProfile,
} from '@ipos/shared';
import { apiClient } from './api.service';

export interface IQueryUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  accountStatus?: AccountStatusEnum;
  roleId?: number;
}

export const usersApi = {
  async findAll(
    params?: IQueryUsersParams
  ): Promise<IPaginatedResponse<IUserProfile>> {
    const { data } = await apiClient.get<IPaginatedResponse<IUserProfile>>(
      '/users',
      { params }
    );
    return data;
  },

  async findOne(id: string): Promise<IUserProfile> {
    const { data } = await apiClient.get<IUserProfile>(`/users/${id}`);
    return data;
  },

  async create(dto: ICreateUserDto): Promise<IUserProfile> {
    const { data } = await apiClient.post<IUserProfile>('/users', dto);
    return data;
  },

  async update(id: string, dto: IUpdateUserDto): Promise<IUserProfile> {
    const { data } = await apiClient.patch<IUserProfile>(`/users/${id}`, dto);
    return data;
  },

  async updateStatus(
    id: string,
    accountStatus: AccountStatusEnum
  ): Promise<IUserProfile> {
    const { data } = await apiClient.patch<IUserProfile>(
      `/users/${id}/status`,
      { accountStatus }
    );
    return data;
  },

  async assignRoles(id: string, roleIds: number[]): Promise<IUserProfile> {
    const { data } = await apiClient.put<IUserProfile>(`/users/${id}/roles`, {
      roleIds,
    });
    return data;
  },

  async resetPassword(
    id: string,
    newPassword: string
  ): Promise<{ message: string }> {
    const { data } = await apiClient.put<{ message: string }>(
      `/users/${id}/reset-password`,
      { newPassword }
    );
    return data;
  },
};
