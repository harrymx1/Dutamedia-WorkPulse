import { AiAdapterType, CanonicalFunction } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateAiProviderConfigDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  presetCode?: string;

  @IsEnum(AiAdapterType)
  adapterType!: AiAdapterType;

  @IsString()
  @MinLength(8)
  @MaxLength(500)
  baseUrl!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(150)
  modelName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  apiKey?: string;

  @IsOptional()
  @IsInt()
  @Min(2000)
  @Max(25000)
  timeoutMs?: number;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(50000)
  dailyGlobalQuota?: number;

  @IsOptional()
  @IsBoolean()
  useStrictJsonMode?: boolean;

  @IsOptional()
  @IsBoolean()
  useZeroTemperature?: boolean;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;
}

export class TestAiAccuracyDto {
  @IsEnum(CanonicalFunction)
  division!: CanonicalFunction;
}
