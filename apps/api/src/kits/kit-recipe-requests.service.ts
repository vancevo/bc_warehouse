import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { CreateKitRecipeRequestDto, ReviewKitRecipeRequestDto } from './kits.dto';
import { KitsService } from './kits.service';

const materialSelect = { id: true, code: true, name: true, unit: true } as const;
const people = {
  requestedBy: { select: { fullName: true } },
  reviewedBy: { select: { fullName: true } },
} satisfies Prisma.KitRecipeRequestInclude;

type RecipeChange = {
  material: { id: string; code: string; name: string; unit: string };
  before: string | null;
  after: string | null;
};

@Injectable()
export class KitRecipeRequestsService {
  constructor(private readonly prisma: PrismaService, private readonly kits: KitsService) {}

  list(kitId: string) {
    return this.prisma.kitRecipeRequest.findMany({
      where: { kitId },
      include: people,
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async submit(kitId: string, dto: CreateKitRecipeRequestDto, requestedById: string) {
    const baseUpdatedAt = new Date(dto.updatedAt);
    if (!Number.isFinite(baseUpdatedAt.getTime())) {
      throw new BadRequestException('Phiên bản định mức không hợp lệ.');
    }
    const proposed = new Map(dto.items.map(({ materialId, quantity }) => [materialId, quantity]));
    if (proposed.size !== dto.items.length) {
      throw new BadRequestException('Mỗi vật tư chỉ được xuất hiện một lần trong định mức.');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Acquire the KIT row before checking its recipe, without publishing a new version.
        await this.lockRecipe(tx, kitId, baseUpdatedAt, baseUpdatedAt);
        const kit = await this.kits.recipe(kitId, tx);
        const existingIds = new Set(kit.items.map((item) => item.materialId));
        const addedIds = [...proposed.keys()].filter((id) => !existingIds.has(id));
        const added = await this.activeMaterials(tx, addedIds);
        const changes: RecipeChange[] = [];

        for (const item of kit.items) {
          const quantity = proposed.get(item.materialId);
          if (quantity === undefined || !item.quantity.equals(quantity)) {
            changes.push({
              material: item.material,
              before: item.quantity.toString(),
              after: quantity === undefined ? null : String(quantity),
            });
          }
        }
        for (const material of added) {
          changes.push({ material, before: null, after: String(proposed.get(material.id)) });
        }
        if (!changes.length) throw new BadRequestException('Định mức chưa có thay đổi.');

        return tx.kitRecipeRequest.create({
          data: { kitId, baseUpdatedAt, changes, requestedById },
          include: people,
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('KIT này đã có yêu cầu đang chờ duyệt.');
      }
      throw error;
    }
  }

  review(kitId: string, id: string, decision: ReviewKitRecipeRequestDto['decision'], reviewedById: string) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.kitRecipeRequest.findFirst({ where: { id, kitId } });
      if (!request) throw new NotFoundException('Không tìm thấy yêu cầu chỉnh sửa.');
      if (request.status !== 'PENDING') throw new ConflictException('Yêu cầu này đã được xử lý.');

      if (decision === 'APPROVED') {
        const nextVersion = new Date(Math.max(Date.now(), request.baseUpdatedAt.getTime() + 1));
        await this.lockRecipe(tx, kitId, request.baseUpdatedAt, nextVersion);
      }
      const reviewed = await tx.kitRecipeRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: decision, reviewedById, reviewedAt: new Date() },
      });
      if (!reviewed.count) throw new ConflictException('Yêu cầu này đã được xử lý.');

      if (decision === 'APPROVED') {
        const changes = request.changes as RecipeChange[];
        await this.activeMaterials(tx, changes.filter((change) => change.before === null).map((change) => change.material.id));
        for (const { material, before, after } of changes) {
          const materialId = material.id;
          const where = { kitId_materialId: { kitId, materialId } };
          if (after === null) {
            await tx.kitItem.delete({ where });
          } else if (before === null) {
            await tx.kitItem.create({ data: { kitId, materialId, quantity: after } });
          } else {
            await tx.kitItem.update({ where, data: { quantity: after } });
          }
        }
      }
      return tx.kitRecipeRequest.findUniqueOrThrow({ where: { id }, include: people });
    });
  }

  private async lockRecipe(tx: Prisma.TransactionClient, id: string, previous: Date, next: Date) {
    const update = await tx.kit.updateMany({
      where: { id, active: true, updatedAt: previous },
      data: { updatedAt: next },
    });
    if (!update.count) {
      await this.kits.recipe(id, tx);
      throw new ConflictException('Định mức gốc đã thay đổi. Hãy dùng bản hiện tại để gửi yêu cầu mới.');
    }
  }

  private async activeMaterials(tx: Prisma.TransactionClient, ids: string[]) {
    if (!ids.length) return [];
    const materials = await tx.material.findMany({
      where: { id: { in: ids }, active: true },
      select: materialSelect,
      orderBy: { code: 'asc' },
    });
    if (materials.length !== ids.length) {
      throw new BadRequestException('Có vật tư thêm mới không tồn tại hoặc đã ngừng sử dụng.');
    }
    return materials;
  }
}
