import { Module } from '@nestjs/common';
import { DailyController } from './controllers/daily.controller';
import { OvertimeReportController } from './controllers/overtime-report.controller';
import { BlockerController } from './controllers/blocker.controller';
import { BlockerTaxonomyController } from './controllers/blocker-taxonomy.controller';
import { DailyService } from './services/daily.service';
import { OvertimeReportService } from './services/overtime-report.service';
import { BlockerService } from './services/blocker.service';
import { BlockerTaxonomyService } from './services/blocker-taxonomy.service';
import { BlockerDependencySlaService } from './services/blocker-dependency-sla.service';
import { OperatingHoursCalculator } from './services/operating-hours.calculator';
import { BlockerEscalationWorkerService } from './services/blocker-escalation.worker';
import { WorkdayService } from './services/workday.service';
import { WorkEvidenceService } from './services/work-evidence.service';
import { ClockService } from '../common/time/clock.service';
import { StorageModule } from '../common/storage/storage.module';
import { SystemJobLockModule } from '../common/concurrency/system-job-lock.module';
import { AuthModule } from '../auth/auth.module';
import { PolicyModule } from '../policy/policy.module';
import { OrganizationModule } from '../organization/organization.module';
import { PointsModule } from '../points/points.module';
import { AiModule } from '../ai/ai.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    AuthModule,
    PolicyModule,
    OrganizationModule,
    StorageModule,
    SystemJobLockModule,
    PointsModule,
    AiModule,
    NotificationModule,
  ],
  controllers: [DailyController, OvertimeReportController, BlockerController, BlockerTaxonomyController],
  providers: [
    DailyService,
    OvertimeReportService,
    BlockerService,
    BlockerTaxonomyService,
    BlockerDependencySlaService,
    OperatingHoursCalculator,
    BlockerEscalationWorkerService,
    WorkdayService,
    WorkEvidenceService,
    ClockService,
  ],
  exports: [
    DailyService,
    OvertimeReportService,
    BlockerService,
    BlockerTaxonomyService,
    BlockerDependencySlaService,
    OperatingHoursCalculator,
    BlockerEscalationWorkerService,
    WorkdayService,
    WorkEvidenceService,
  ],
})
export class DailyModule {}

