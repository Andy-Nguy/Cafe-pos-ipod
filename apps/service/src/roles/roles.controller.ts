import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { IRoleDetail, PermissionCodeEnum } from '@ipos/shared';
import type { Request } from 'express';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { CurrentUser, IRequestUser } from '../decorators/current-user.decorator';
import { AssignRoleMembersDto } from './dto/assign-role-members.dto';
import { AssignRolePermissionsDto } from './dto/assign-role-permissions.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { RolesService } from './roles.service';

@ApiTags('Roles')
@ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @CheckPermissions(PermissionCodeEnum.VIEW_ROLE_LIST)
  @ApiOperation({
    summary: 'Lấy danh sách vai trò kèm quyền hạn và số thành viên (VIEW_ROLE_LIST)',
  })
  findAll(): Promise<IRoleDetail[]> {
    return this.rolesService.findAll();
  }

  @Post()
  @CheckPermissions(PermissionCodeEnum.CREATE_ROLE)
  @ApiOperation({
    summary: 'Tạo vai trò tùy chỉnh mới (CREATE_ROLE)',
  })
  createRole(
    @CurrentUser() currentUser: IRequestUser,
    @Body() dto: CreateRoleDto,
    @Req() req: Request
  ): Promise<IRoleDetail> {
    return this.rolesService.createRole(currentUser, dto, req.ip ?? null);
  }

  @Patch(':id')
  @CheckPermissions(PermissionCodeEnum.UPDATE_ROLE)
  @ApiParam({ name: 'id', type: Number, description: 'ID của vai trò' })
  @ApiOperation({
    summary: 'Cập nhật tên hiển thị và mô tả vai trò (UPDATE_ROLE)',
  })
  updateRole(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoleDto,
    @Req() req: Request
  ): Promise<IRoleDetail> {
    return this.rolesService.updateRole(currentUser, id, dto, req.ip ?? null);
  }

  @Delete(':id')
  @CheckPermissions(PermissionCodeEnum.DELETE_ROLE)
  @ApiParam({ name: 'id', type: Number, description: 'ID của vai trò' })
  @ApiOperation({
    summary: 'Xóa vai trò tùy chỉnh khi chưa có nhân viên sử dụng (DELETE_ROLE)',
  })
  deleteRole(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request
  ): Promise<{ message: string }> {
    return this.rolesService.deleteRole(currentUser, id, req.ip ?? null);
  }

  @Put(':id/permissions')
  @CheckPermissions(PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS)
  @ApiParam({ name: 'id', type: Number, description: 'ID của vai trò' })
  @ApiOperation({
    summary: 'Cập nhật danh sách quyền hạn cho vai trò (ASSIGN_ROLE_PERMISSIONS)',
  })
  assignPermissions(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignRolePermissionsDto,
    @Req() req: Request
  ): Promise<IRoleDetail> {
    return this.rolesService.assignPermissions(
      currentUser,
      id,
      dto,
      req.ip ?? null
    );
  }

  @Put(':id/members')
  @CheckPermissions(PermissionCodeEnum.ASSIGN_USER_ROLE)
  @ApiParam({ name: 'id', type: Number, description: 'ID của vai trò' })
  @ApiOperation({
    summary: 'Cập nhật danh sách nhân viên thuộc vai trò (ASSIGN_USER_ROLE)',
  })
  assignMembers(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignRoleMembersDto,
    @Req() req: Request
  ): Promise<IRoleDetail> {
    return this.rolesService.assignMembers(
      currentUser,
      id,
      dto,
      req.ip ?? null
    );
  }
}
