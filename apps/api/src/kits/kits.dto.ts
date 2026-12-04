import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsIn, IsNumber, IsUUID, Max, Min, ValidateNested } from 'class-validator';

class KitRecipeItemDto {
  @IsUUID()
  materialId: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(99999999999.999)
  quantity: number;
}

export class CreateKitRecipeRequestDto {
  @IsDateString({ strict: true })
  updatedAt: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => KitRecipeItemDto)
  items: KitRecipeItemDto[];
}

export class ReviewKitRecipeRequestDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision: 'APPROVED' | 'REJECTED';
}
