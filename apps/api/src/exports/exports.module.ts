import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InventoryModule } from '../inventory/inventory.module';
import { KitsModule } from '../kits/kits.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { ExportsController } from './exports.controller';
import { ExportsService } from './exports.service';

@Module({
  imports: [AuthModule, InventoryModule, TransactionsModule, KitsModule],
  controllers: [ExportsController],
  providers: [ExportsService],
})
export class ExportsModule {}
