import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { SystemJobLockService } from './system-job-lock.service';

@Module({
  imports: [PrismaModule],
  providers: [SystemJobLockService],
  exports: [SystemJobLockService],
})
export class SystemJobLockModule {}
