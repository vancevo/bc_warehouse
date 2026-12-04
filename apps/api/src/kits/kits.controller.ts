import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../common/auth.types';
import { CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { KitRecipeRequestsService } from './kit-recipe-requests.service';
import { CreateKitRecipeRequestDto, ReviewKitRecipeRequestDto } from './kits.dto';
import { KitsService } from './kits.service';

@Controller('kits')
@UseGuards(JwtAuthGuard, RolesGuard)
export class KitsController {
  constructor(private readonly kits: KitsService, private readonly requests: KitRecipeRequestsService) {}

  @Get()
  list() {
    return this.kits.list();
  }

  @Get('capacity')
  capacity(@Query('hubId') hubId?: string) {
    return this.kits.capacity(hubId);
  }

  @Get('summary')
  summary(@Query('hubId') hubId?: string) {
    return this.kits.summary(hubId);
  }

  @Get(':kitId/recipe-requests')
  @Roles(Role.ADMIN, Role.STAFF)
  listRequests(@Param('kitId') kitId: string) {
    return this.requests.list(kitId);
  }

  @Post(':kitId/recipe-requests')
  @Roles(Role.ADMIN, Role.STAFF)
  submitRequest(@Param('kitId') kitId: string, @Body() dto: CreateKitRecipeRequestDto, @CurrentUser() user: AuthUser) {
    return this.requests.submit(kitId, dto, user.id);
  }

  @Patch(':kitId/recipe-requests/:id')
  @Roles(Role.ADMIN)
  reviewRequest(
    @Param('kitId') kitId: string, @Param('id') id: string,
    @Body() dto: ReviewKitRecipeRequestDto, @CurrentUser() user: AuthUser,
  ) {
    return this.requests.review(kitId, id, dto.decision, user.id);
  }
}
