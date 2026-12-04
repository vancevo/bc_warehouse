import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

const recipeInclude = {
  items: {
    include: { material: { select: { id: true, code: true, name: true, unit: true } } },
    orderBy: { material: { code: 'asc' } },
  },
} satisfies Prisma.KitInclude;

@Injectable()
export class KitsService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.kit.findMany({
      where: { active: true },
      include: recipeInclude,
      orderBy: { code: 'asc' },
    });
  }

  async recipe(id: string, db: Prisma.TransactionClient = this.prisma) {
    const kit = await db.kit.findFirst({ where: { id, active: true }, include: recipeInclude });
    if (!kit) throw new NotFoundException('Không tìm thấy KIT.');
    return kit;
  }

  async capacity(hubId?: string) {
    const [hubs, kits, stocks] = await Promise.all([
      this.prisma.hub.findMany({
        where: hubId ? { id: hubId, active: true } : { active: true },
        orderBy: { code: 'asc' },
      }),
      this.list(),
      this.prisma.stock.findMany({ where: hubId ? { hubId } : undefined }),
    ]);
    if (hubId && hubs.length === 0) throw new NotFoundException('Không tìm thấy hub.');

    const stockMap = new Map(stocks.map((stock) => [`${stock.hubId}:${stock.materialId}`, stock.quantity]));
    return hubs.map((hub) => ({
      hub: { id: hub.id, code: hub.code, name: hub.name },
      kits: kits.map((kit) => {
        const limits = kit.items.map((item) => {
          const stock = stockMap.get(`${hub.id}:${item.materialId}`) ?? new Prisma.Decimal(0);
          return {
            material: item.material,
            stock: stock.toNumber(),
            perKit: item.quantity.toNumber(),
            possibleKits: stock.div(item.quantity).floor().toNumber(),
          };
        });
        const maximum = limits.length ? Math.min(...limits.map((item) => item.possibleKits)) : 0;
        return {
          id: kit.id,
          code: kit.code,
          name: kit.name,
          maximum,
          limitingMaterials: limits.filter((item) => item.possibleKits === maximum),
        };
      }),
    }));
  }

  async summary(hubId?: string) {
    const [capacity, issued] = await Promise.all([
      this.capacity(hubId),
      this.prisma.stockTransaction.groupBy({
        by: ['hubId', 'kitId'],
        where: {
          type: 'KIT_OUT',
          status: 'POSTED',
          ...(hubId && { hubId }),
          kitId: { not: null },
        },
        _sum: { kitQuantity: true },
      }),
    ]);
    const issuedMap = new Map(issued.map((row) => [`${row.hubId}:${row.kitId}`, row._sum.kitQuantity ?? 0]));
    return capacity.map((hub) => ({
      hub: hub.hub,
      kits: hub.kits.map((kit) => {
        const key = `${hub.hub.id}:${kit.id}`;
        const issuedQuantity = issuedMap.get(key) ?? 0;
        return {
          ...kit,
          issuedQuantity,
        };
      }),
    }));
  }
}
