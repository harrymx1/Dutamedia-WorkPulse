import { EmailTransportType } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateEmailChannelDto {
  @IsBoolean()
  emailEnabled!: boolean;

  @IsEnum(EmailTransportType)
  emailTransport!: EmailTransportType;

  @IsString()
  @MaxLength(40)
  emailPresetCode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  smtpHost?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  smtpPort?: number;

  @IsOptional()
  @IsBoolean()
  smtpSecure?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  smtpUsername?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  emailSecret?: string;

  @IsString()
  @MaxLength(150)
  emailFromName!: string;

  @IsOptional()
  @IsEmail({}, { message: 'Alamat email pengirim tidak valid.' })
  @MaxLength(255)
  emailFromAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  emailReplyTo?: string;

  @IsOptional()
  @IsInt()
  @Min(3000)
  @Max(20000)
  emailTimeoutMs?: number;
}

export class UpdateTelegramChannelDto {
  @IsBoolean()
  telegramEnabled!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  telegramBotToken?: string;

  @IsOptional()
  @IsInt()
  @Min(3000)
  @Max(20000)
  telegramTimeoutMs?: number;
}

export class TriggerMatrixItemDto {
  @IsString()
  @MaxLength(80)
  trigger!: string;

  @IsBoolean()
  email!: boolean;

  @IsBoolean()
  telegram!: boolean;
}

export class UpdateTriggerMatrixDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TriggerMatrixItemDto)
  items!: TriggerMatrixItemDto[];
}

export class TestChannelDeliveryDto {
  @IsString()
  @MaxLength(32)
  channel!: string;

  @IsString()
  @MaxLength(255)
  recipient!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  eventType?: string;
}
