import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PolicyModule } from '../policy/policy.module';
import { PrismaModule } from '../prisma/prisma.module';
import { WorkWeightExamplesController } from './controllers/work-weight-examples.controller';
import { WorkWeightExamplesService } from './services/work-weight-examples.service';

@Module({
  imports: [PrismaModule, AuthModule, PolicyModule],
  controllers: [WorkWeightExamplesController],
  providers: [WorkWeightExamplesService],
  exports: [WorkWeightExamplesService],
})
export class PointsModule {}
