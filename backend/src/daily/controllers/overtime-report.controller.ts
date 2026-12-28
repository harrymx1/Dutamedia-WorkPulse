import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { OvertimeReportService } from '../services/overtime-report.service';
import { CreateOvertimeReportDto, UpdateOvertimeReportDto } from '../dto/overtime-report.dto';

@Controller(['daily/overtime', 'api/daily/overtime', 'api/v1/daily/overtime'])
@UseGuards(AuthGuard, CsrfGuard)
export class OvertimeReportController {
  constructor(private readonly overtimeReportService: OvertimeReportService) {}

  @Get('context')
  async getContext(@Req() req: any, @Query('workDate') workDate?: string) {
    return this.overtimeReportService.getContext(req.user.id, workDate);
  }

  @Post()
  async createOvertimeReport(@Req() req: any, @Body() dto: CreateOvertimeReportDto) {
    return this.overtimeReportService.createOvertimeReport(req.user.id, dto);
  }

  @Patch(':id')
  async updateOvertimeReport(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateOvertimeReportDto,
  ) {
    return this.overtimeReportService.updateOvertimeReport(req.user.id, id, dto);
  }

  @Delete(':id')
  async deleteOvertimeReport(@Req() req: any, @Param('id') id: string) {
    return this.overtimeReportService.deleteOvertimeReport(req.user.id, id);
  }
}
