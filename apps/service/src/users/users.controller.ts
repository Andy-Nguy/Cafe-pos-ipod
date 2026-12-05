import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  IPaginatedResponse,
  IUserProfile,
  PermissionCodeEnum,
} from '@ipos/shared';
import type { Request } from 'express';
import { SWAGGER_BEARER_AUTH_NAME } from '../config/swagger.config';
import { CheckPermissions } from '../decorators/check-permissions.decorator';
import { CurrentUser, IRequestUser } from '../decorators/current-user.decorator';
import { AssignUserRolesDto } from './dto/assign-user-roles.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth(SWAGGER_BEARER_AUTH_NAME)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @CheckPermissions(PermissionCodeEnum.VIEW_USER_LIST)
  @ApiOperation({
    summary: 'Lấy danh sách nhân viên có phân trang và bộ lọc (VIEW_USER_LIST)',
  })
  findAll(
    @Query() query: QueryUsersDto
  ): Promise<IPaginatedResponse<IUserProfile>> {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  @CheckPermissions(PermissionCodeEnum.VIEW_USER_LIST)
  @ApiParam({ name: 'id', format: 'uuid', description: 'UUID của nhân viên' })
  @ApiOperation({
    summary: 'Xem chi tiết hồ sơ nhân viên (VIEW_USER_LIST)',
  })
  findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<IUserProfile> {
    return this.usersService.findOne(id);
  }

  @Post()
  @CheckPermissions(PermissionCodeEnum.CREATE_USER)
  @ApiOperation({
    summary: 'Tạo tài khoản nhân viên mới (CREATE_USER)',
  })
  createUser(
    @CurrentUser() currentUser: IRequestUser,
    @Body() dto: CreateUserDto,
    @Req() req: Request
  ): Promise<IUserProfile> {
    return this.usersService.createUser(currentUser, dto, req.ip ?? null);
  }

  @Patch(':id')
  @CheckPermissions(PermissionCodeEnum.UPDATE_USER)
  @ApiParam({ name: 'id', format: 'uuid', description: 'UUID của nhân viên' })
  @ApiOperation({
    summary: 'Cập nhật họ tên, số điện thoại nhân viên (UPDATE_USER)',
  })
  updateUser(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserDto,
    @Req() req: Request
  ): Promise<IUserProfile> {
    return this.usersService.updateUser(currentUser, id, dto, req.ip ?? null);
  }

  @Patch(':id/status')
  @CheckPermissions(PermissionCodeEnum.DISABLE_USER)
  @ApiParam({ name: 'id', format: 'uuid', description: 'UUID của nhân viên' })
  @ApiOperation({
    summary: 'Kích hoạt hoặc vô hiệu hóa tài khoản nhân viên (DISABLE_USER)',
  })
  updateStatus(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserStatusDto,
    @Req() req: Request
  ): Promise<IUserProfile> {
    return this.usersService.updateStatus(currentUser, id, dto, req.ip ?? null);
  }

  @Put(':id/roles')
  @CheckPermissions(PermissionCodeEnum.ASSIGN_USER_ROLE)
  @ApiParam({ name: 'id', format: 'uuid', description: 'UUID của nhân viên' })
  @ApiOperation({
    summary: 'Gán lại danh sách vai trò cho nhân viên (ASSIGN_USER_ROLE)',
  })
  assignRoles(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignUserRolesDto,
    @Req() req: Request
  ): Promise<IUserProfile> {
    return this.usersService.assignRoles(currentUser, id, dto, req.ip ?? null);
  }

  @Put(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  @CheckPermissions(PermissionCodeEnum.RESET_USER_PASSWORD)
  @ApiParam({ name: 'id', format: 'uuid', description: 'UUID của nhân viên' })
  @ApiOperation({
    summary:
      'Đặt lại mật khẩu nhân viên và thu hồi phiên đăng nhập (RESET_USER_PASSWORD)',
  })
  resetPassword(
    @CurrentUser() currentUser: IRequestUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ResetPasswordDto,
    @Req() req: Request
  ): Promise<{ message: string }> {
    return this.usersService.resetPassword(
      currentUser,
      id,
      dto,
      req.ip ?? null
    );
  }
}
