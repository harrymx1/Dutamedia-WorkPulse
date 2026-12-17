import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PolicyModule } from '../policy/policy.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ClockService } from '../common/time/clock.service';
import { OperatingHoursCalculator } from '../daily/services/operating-hours.calculator';
import { WorkWeightExamplesController } from './controllers/work-weight-examples.controller';
import { WorkWeightExamplesService } from './services/work-weight-examples.service';
import { PointTargetCalculatorService } from './services/point-target-calculator.service';
import { PointLedgerEngineService } from './services/point-ledger-engine.service';
import { PointDailySchedulerService } from './services/point-daily-scheduler.service';

@Module({
  imports: [PrismaModule, AuthModule, PolicyModule],
  controllers: [WorkWeightExamplesController],
  providers: [
    ClockService,
    OperatingHoursCalculator,
    WorkWeightExamplesService,
    PointTargetCalculatorService,
    PointLedgerEngineService,
    PointDailySchedulerService,
  ],
  exports: [
    WorkWeightExamplesService,
    PointTargetCalculatorService,
    PointLedgerEngineService,
    PointDailySchedulerService,
  ],
})
export class PointsModule {}
