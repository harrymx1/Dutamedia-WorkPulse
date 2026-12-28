import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class SuggestTaskWeightDto {
  @IsString()
  @MinLength(10, {
    message: 'Uraian tugas minimal 10 karakter agar AI dapat menilai bobot dengan wajar.',
  })
  @MaxLength(2000)
  taskText!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  projectCode?: string;

  @IsOptional()
  @IsUUID('4')
  blockerId?: string;

  @IsOptional()
  @IsIn(['FORM_DRAFT', 'MORNING_DRAFT', 'ADDITIONAL_WORK_DRAFT', 'OVERTIME_DRAFT'])
  sourceStage?: 'FORM_DRAFT' | 'MORNING_DRAFT' | 'ADDITIONAL_WORK_DRAFT' | 'OVERTIME_DRAFT';
}
