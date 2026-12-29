import { Module } from '@nestjs/common';
import { LeaveController } from './controllers/leave.controller';
import { LeaveService } from './services/leave.service';
import { ClockService } from '../common/time/clock.service';
import { AuthModule } from '../auth/auth.module';
import { PointsModule } from '../points/points.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [AuthModule, PointsModule, NotificationModule],
  controllers: [LeaveController],
  providers: [LeaveService, ClockService],
  exports: [LeaveService],
})
export class LeaveModule {}

