import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Req } from '@nestjs/common';
import { AuthenticatedOnly } from '@car-repair/nest';
import { type FastifyRequest } from 'fastify';
import { UserService } from './user.service';
import {
  AddUserPermissionDto,
  DeleteUserPermissionDto,
  SetUserRoleDto,
  SyncUserPermissionsDto,
} from '../auth-module/dto/auth.dto';
import { GetManyQueryDto } from '../common/dto/get-many-query.dto';

// Route surface /Users — wire contract preserved from routes/user.route.ts
// (prefix "/Users/"). Handler names equal the legacy permission segments
// (auth.UserController.GetManyUsers etc.); all routes return 200 (Fastify
// default) with the service's reply, including the void ones (empty body).
@Controller('Users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  // Authenticated-only: any user reads their own context.
  @AuthenticatedOnly()
  @Get()
  GetUserByContext(@Req() request: FastifyRequest & { user?: { id: number } }) {
    return this.userService.getUserById(request.user!.id);
  }

  // Permission: auth.UserController.GetManyUsers (admin listing)
  @Get('Admin')
  GetManyUsers(@Query() query: GetManyQueryDto) {
    return this.userService.getMany(query);
  }

  // Permission: auth.UserController.SetUserRole
  @Post(':id/SetRole')
  SetUserRole(@Param('id', ParseIntPipe) id: number, @Body() body: SetUserRoleDto) {
    return this.userService.setUserRole(id, body);
  }

  // Permission: auth.UserController.AddUserPermission
  @Post(':id/AddUserPermission')
  AddUserPermission(@Param('id', ParseIntPipe) id: number, @Body() body: AddUserPermissionDto) {
    return this.userService.addUserPermission(id, body);
  }

  // Permission: auth.UserController.DeleteUserPermission
  @Delete(':id/DeleteUserPermission')
  DeleteUserPermission(@Param('id', ParseIntPipe) id: number, @Body() body: DeleteUserPermissionDto) {
    return this.userService.removeUserPermission(id, body);
  }

  // Permission: auth.UserController.GetUserPermissions
  @Get(':id/GetUserPermissions')
  GetUserPermissions(@Param('id', ParseIntPipe) id: number) {
    return this.userService.getUserPermissions(id);
  }

  // Permission: auth.UserController.SyncUserPermissions
  @Put(':id/SyncUserPermissions')
  SyncUserPermissions(@Param('id', ParseIntPipe) id: number, @Body() body: SyncUserPermissionsDto) {
    return this.userService.syncUserPermissions(id, body);
  }
}
