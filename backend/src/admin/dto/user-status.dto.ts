import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { UserStatus } from '@prisma/client';

export class UpdateUserStatusDto {
  @IsNotEmpty({ message: 'Status pengguna wajib diisi' })
  @IsEnum(UserStatus, { message: 'Nilai status tidak valid' })
  status!: UserStatus;

  @IsOptional()
  @IsString({ message: 'Alasan harus berupa teks' })
  @MaxLength(500, { message: 'Alasan maksimal 500 karakter' })
  reason?: string;
}

export class InvitationActionDto {
  @IsOptional()
  @IsString({ message: 'Catatan alasan harus berupa teks' })
  @MaxLength(500, { message: 'Catatan alasan maksimal 500 karakter' })
  reason?: string;

  @IsOptional()
  @ValidateIf((o) => o.personalEmail !== undefined && String(o.personalEmail).trim() !== '')
  @IsEmail({}, { message: 'Format alamat email pribadi tidak valid' })
  @MaxLength(255, { message: 'Alamat email pribadi maksimal 255 karakter' })
  personalEmail?: string;

  @IsOptional()
  @IsBoolean({ message: 'Pilihan kirim ke email pribadi harus berupa boolean' })
  alsoSendToPersonalEmail?: boolean;
}

export class UpdateUserContactChannelsDto {
  @IsOptional()
  @ValidateIf((o) => o.personalEmail !== undefined && o.personalEmail !== null && String(o.personalEmail).trim() !== '')
  @IsEmail({}, { message: 'Format alamat email pribadi tidak valid' })
  @MaxLength(255, { message: 'Alamat email pribadi maksimal 255 karakter' })
  personalEmail?: string | null;

  @IsOptional()
  @ValidateIf((o) => o.telegramChatId !== undefined && o.telegramChatId !== null && String(o.telegramChatId).trim() !== '')
  @Matches(/^-?\d{5,20}$/, {
    message: 'Telegram Chat ID harus berupa angka 5 sampai 20 digit',
  })
  telegramChatId?: string | null;

  @IsOptional()
  @IsBoolean()
  unlinkTelegram?: boolean;
}
