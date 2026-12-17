import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Req } from '@nestjs/common';
import { Public, AuthenticatedOnly } from '@car-repair/nest';
import { type FastifyRequest } from 'fastify';
import { AuthService } from './auth.service';
import {
  CreateRolePermissionDto,
  LogoutDto,
  RefreshDto,
  SendOtpDto,
  SyncRolePermissionsDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { GetManyQueryDto } from '../common/dto/get-many-query.dto';
import { Role } from 'src/infrastructure/database/generated/prisma/enums';

/** Best-effort client context for session audit columns. */
function sessionContext(request: FastifyRequest) {
  const ua = request.headers['user-agent'];
  return {
    ip: request.ip,
    userAgent: Array.isArray(ua) ? ua[0] : (ua),
  };
}

// Route surface /Auth — wire contract preserved from routes/auth.route.ts
// (prefix "/Auth/", ignoreTrailingSlash). Handler names equal the legacy
// permission segments (auth.AuthController.GetRoles etc.). SendOtp and
// Logout answer 204 + empty body; VerifyOtp/Refresh answer 200 + token pair;
// CreateRolePermission answers 201 + empty body (Fastify default).
@Controller('Auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Public: pre-login, throttled per mobile.
  @Public()
  @HttpCode(204)
  @Post('SendOtp')
  async SendOtp(@Body() body: SendOtpDto) {
    await this.authService.sendOtp(body);
  }

  // Public: pre-login. 200 is Fastify's POST default.
  @Public()
  @Post('VerifyOtp')
  VerifyOtp(@Body() body: VerifyOtpDto, @Req() request: FastifyRequest) {
    return this.authService.verifyOtp(body, sessionContext(request));
  }

  // Public: the refresh token itself is the credential.
  @Public()
  @Post('Refresh')
  Refresh(@Body() body: RefreshDto, @Req() request: FastifyRequest) {
    return this.authService.refresh(body, sessionContext(request));
  }

  // Authenticated-only: revokes the caller's own refresh token.
  @AuthenticatedOnly()
  @HttpCode(204)
  @Post('Logout')
  async Logout(@Body() body: LogoutDto, @Req() request: FastifyRequest & { user?: { id: number } }) {
    await this.authService.logout(body, { userId: request.user!.id });
  }

  // Permission: auth.AuthController.GetRolePermissions
  @Get('RolePermissions')
  GetRolePermissions(@Query() query: GetManyQueryDto) {
    return this.authService.getRolePermissions(query);
  }

  // Permission: auth.AuthController.GetRolePermissionsByRole
  @Get('RolePermissions/Role/:role')
  GetRolePermissionsByRole(@Param('role') role: Role) {
    return this.authService.getRolePermissionsByRole(role);
  }

  // Permission: auth.AuthController.GetPermissionReferences
  @Get('PermissionReferences')
  GetPermissionReferences() {
    return this.authService.getPermissionReferences();
  }

  // Permission: auth.AuthController.GetRoles
  @Get('Roles')
  GetRoles() {
    return this.authService.getRoles();
  }

  // Permission: auth.AuthController.SyncRolePermissions
  @Put('RolePermissions')
  SyncRolePermissions(@Body() body: SyncRolePermissionsDto) {
    return this.authService.syncRolePermissions(body);
  }

  // Permission: auth.AuthController.CreateRolePermission (201 default)
  @Post('RolePermissions')
  async CreateRolePermission(@Body() body: CreateRolePermissionDto) {
    await this.authService.createRolePermission(body);
  }

  // Permission: auth.AuthController.DeleteRolePermission
  @HttpCode(204)
  @Delete('RolePermissions/:id')
  async DeleteRolePermission(@Param('id', ParseIntPipe) id: number) {
    await this.authService.deleteRolePermission(id);
  }
}
