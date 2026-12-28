import {
  Body,
  Controller,
  Delete,
  Get,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DailyService } from '../services/daily.service';
import {
  UploadedEvidenceFile,
  WorkEvidenceService,
} from '../services/work-evidence.service';
import { SubmitMorningCheckinDto } from '../dto/submit-morning-checkin.dto';
import {
  DeleteAdditionalWorkDto,
  SubmitAdditionalWorkDto,
} from '../dto/submit-additional-work.dto';
import { SubmitEodOutcomeDto } from '../dto/submit-eod-outcome.dto';
import { ReviewZeroCommitmentDto } from '../dto/review-zero-commitment.dto';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { ScopeResolverService } from '../../organization/services/scope-resolver.service';
import { BypassEnvelope } from '../../common/decorators/bypass-envelope.decorator';
import { WORK_EVIDENCE_MAX_FILE_SIZE } from '../../common/storage/storage.service';

@Controller(['daily', 'api/daily', 'api/v1/daily'])
@UseGuards(AuthGuard, CsrfGuard)
export class DailyController {
  constructor(
    private readonly dailyService: DailyService,
    private readonly scopeResolver: ScopeResolverService,
    @Optional() private readonly workEvidenceService?: WorkEvidenceService,
  ) {}

  @Post('evidences/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: WORK_EVIDENCE_MAX_FILE_SIZE },
    }),
  )
  async uploadEvidence(
    @Req() req: any,
    @UploadedFile() file: UploadedEvidenceFile | undefined,
    @Body('stage') stage?: string,
    @Body('caption') caption?: string,
  ) {
    return this.workEvidenceService!.uploadDraftEvidence(
      req.user.id,
      file,
      stage,
      caption,
    );
  }

  @Delete('evidences/:evidenceId')
  async deleteEvidence(@Req() req: any, @Param('evidenceId') evidenceId: string) {
    return this.workEvidenceService!.deleteEvidence(req.user.id, evidenceId);
  }

  @Get('evidences/:evidenceId/file')
  @BypassEnvelope()
  async downloadEvidenceFile(
    @Req() req: any,
    @Param('evidenceId') evidenceId: string,
    @Res() res: any,
  ) {
    const file = await this.workEvidenceService!.getEvidenceFileForDownload(
      req.user.id,
      evidenceId,
    );
    const disposition = file.inlinePreview ? 'inline' : 'attachment';
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', String(file.fileSize));
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(file.fileName)}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.send(file.fileData);
  }

  @Get('today')
  async getTodayState(@Req() req: any, @Query('date') date?: string) {
    const targetDate = date ? new Date(date) : undefined;
    return this.dailyService.getTodayState(req.user.id, targetDate);
  }

  @Post('morning')
  async submitMorningCheckin(@Req() req: any, @Body() dto: SubmitMorningCheckinDto) {
    return this.dailyService.submitMorningCheckin(req.user.id, dto);
  }

  @Post('records/:id/review-zero-commitment')
  async reviewZeroCommitment(
    @Req() req: any,
    @Param('id') recordId: string,
    @Body() dto: ReviewZeroCommitmentDto,
  ) {
    return this.dailyService.reviewZeroCommitment(req.user.id, recordId, dto);
  }

  @Post('records/:id/additional-work')
  async submitAdditionalWork(
    @Req() req: any,
    @Param('id') recordId: string,
    @Body() dto: SubmitAdditionalWorkDto,
  ) {
    return this.dailyService.submitAdditionalWork(req.user.id, recordId, dto);
  }

  @Post('additional-work')
  async submitTodayAdditionalWork(@Req() req: any, @Body() dto: SubmitAdditionalWorkDto) {
    return this.dailyService.submitTodayAdditionalWork(req.user.id, dto);
  }

  @Patch('additional-work/:workId')
  async updateAdditionalWork(
    @Req() req: any,
    @Param('workId') workId: string,
    @Body() dto: SubmitAdditionalWorkDto,
  ) {
    return this.dailyService.updateAdditionalWork(req.user.id, workId, dto);
  }

  @Delete('additional-work/:workId')
  async deleteAdditionalWork(
    @Req() req: any,
    @Param('workId') workId: string,
    @Body() dto: DeleteAdditionalWorkDto,
  ) {
    return this.dailyService.deleteAdditionalWork(req.user.id, workId, dto.reason);
  }

  @Post('eod')
  async submitEodOutcome(@Req() req: any, @Body() dto: SubmitEodOutcomeDto) {
    return this.dailyService.submitEodOutcome(req.user.id, dto);
  }

  @Get('history')
  async getWeeklyHistory(
    @Req() req: any,
    @Query('userId') userId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const targetUserId = userId || req.user.id;
    if (targetUserId !== req.user.id) {
      await this.scopeResolver.enforceUserScope(req.user.id, targetUserId);
    }
    return this.dailyService.getWeeklyHistory(targetUserId, startDate, endDate);
  }
}

