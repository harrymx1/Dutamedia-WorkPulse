import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PolicyModule } from '../policy/policy.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AiModule } from '../ai/ai.module';
import { StorageModule } from '../common/storage/storage.module';
import { SystemJobLockModule } from '../common/concurrency/system-job-lock.module';
import { NotificationModule } from '../notification/notification.module';
import { ClockService } from '../common/time/clock.service';
import { OperatingHoursCalculator } from '../daily/services/operating-hours.calculator';
import { WorkWeightExamplesController } from './controllers/work-weight-examples.controller';
import { WorkWeightExamplesService } from './services/work-weight-examples.service';
import { PointTargetCalculatorService } from './services/point-target-calculator.service';
import { PointLedgerEngineService } from './services/point-ledger-engine.service';
import { PointDailySchedulerService } from './services/point-daily-scheduler.service';
import { PointReviewsService } from './services/point-reviews.service';
import { PointReviewsController } from './controllers/point-reviews.controller';
import { MyPointsService } from './services/my-points.service';
import { MyPointsController } from './controllers/my-points.controller';
import { TeamPointsRecapService } from './services/team-points-recap.service';
import { TeamPointsRecapController } from './controllers/team-points-recap.controller';

@Module({
  imports: [PrismaModule, AuthModule, PolicyModule, AiModule, StorageModule, SystemJobLockModule, NotificationModule],
  controllers: [
    WorkWeightExamplesController,
    PointReviewsController,
    MyPointsController,
    TeamPointsRecapController,
  ],
  providers: [
    ClockService,
    OperatingHoursCalculator,
    WorkWeightExamplesService,
    PointTargetCalculatorService,
    PointLedgerEngineService,
    PointDailySchedulerService,
    PointReviewsService,
    MyPointsService,
    TeamPointsRecapService,
  ],
  exports: [
    WorkWeightExamplesService,
    PointTargetCalculatorService,
    PointLedgerEngineService,
    PointDailySchedulerService,
    PointReviewsService,
    MyPointsService,
    TeamPointsRecapService,
  ],
})
export class PointsModule {}
