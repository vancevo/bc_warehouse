import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { UpdateKitRecipeDto } from './kits.dto';
import { KitsService } from './kits.service';

@Controller('kits')
@UseGuards(JwtAuthGuard, RolesGuard)
export class KitsController {
  constructor(private readonly kits: KitsService) {}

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

  @Put(':id/recipe')
  @Roles(Role.ADMIN, Role.STAFF)
  updateRecipe(@Param('id') id: string, @Body() dto: UpdateKitRecipeDto) {
    return this.kits.updateRecipe(id, dto);
  }
}
