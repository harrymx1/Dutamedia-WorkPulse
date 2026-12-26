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
  UseGuards,
} from '@nestjs/common';
import { BlockerService } from '../services/blocker.service';
import { BlockerDependencySlaService } from '../services/blocker-dependency-sla.service';
import { BlockerEscalationWorkerService } from '../services/blocker-escalation.worker';
import {
  AcceptRiskBlockerDto,
  DeleteBlockerDto,
  InviteBlockerHelpersDto,
  RaiseBlockerDto,
  ReopenBlockerDto,
  RequestPicTransferDto,
  ResolveBlockerDto,
  RespondPicTransferDto,
  RespondSupportContributionDto,
  UpdateBlockerDto,
  UpdateBlockerSlaModeDto,
} from '../dto/raise-blocker.dto';
import {
  AddBlockerDependencyDto,
  PauseBlockerDto,
  ResumeBlockerDto,
  UpdateBlockerDependencyDto,
} from '../dto/blocker-dependency-pause.dto';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { CsrfGuard } from '../../auth/guards/csrf.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { AuthorityContext, BlockerStatus, CanonicalFunction, CanonicalRole } from '@prisma/client';

@Controller(['blockers', 'api/blockers'])
@UseGuards(AuthGuard, CsrfGuard)
export class BlockerController {
  constructor(
    private readonly blockerService: BlockerService,
    @Optional() private readonly dependencySlaService?: BlockerDependencySlaService,
    @Optional() private readonly escalationWorker?: BlockerEscalationWorkerService,
  ) {}

  @Get('link-candidates')
  async getLinkCandidates(
    @Req() req: any,
    @Query('excludeId') excludeId?: string,
  ) {
    return this.dependencySlaService!.listCandidateBlockersForLinking(
      excludeId,
      req.user?.id,
    );
  }

  @Get('helper-candidates')
  async getHelperCandidates(@Req() req: any) {
    return this.blockerService.getHelperCandidates(req.user.id);
  }

  @Post(':id/dependencies')
  async addDependency(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: AddBlockerDependencyDto,
  ) {
    return this.dependencySlaService!.addDependency(req.user.id, id, dto);
  }

  @Patch(':id/dependencies/:dependencyId')
  async updateDependency(
    @Req() req: any,
    @Param('id') id: string,
    @Param('dependencyId') dependencyId: string,
    @Body() dto: UpdateBlockerDependencyDto,
  ) {
    return this.dependencySlaService!.updateDependency(
      req.user.id,
      id,
      dependencyId,
      dto,
    );
  }

  @Delete(':id/dependencies/:dependencyId')
  async removeDependency(
    @Req() req: any,
    @Param('id') id: string,
    @Param('dependencyId') dependencyId: string,
  ) {
    return this.dependencySlaService!.removeDependency(req.user.id, id, dependencyId);
  }

  @Post(':id/pause')
  async pauseBlocker(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: PauseBlockerDto,
  ) {
    return this.dependencySlaService!.pauseBlocker(req.user.id, id, dto);
  }

  @Post(':id/resume')
  async resumeBlocker(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ResumeBlockerDto,
  ) {
    return this.dependencySlaService!.resumeBlocker(req.user.id, id, dto);
  }

  @Post()
  async raiseBlocker(@Req() req: any, @Body() dto: RaiseBlockerDto) {
    return this.blockerService.raiseBlocker(req.user.id, dto);
  }

  @Get('routing-preview')
  async getRoutingPreview(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('ownerNeededType') ownerNeededType?: AuthorityContext,
    @Query('projectCode') projectCode?: string,
    @Query('waitingForFunction') waitingForFunction?: CanonicalFunction,
  ) {
    const [slaMinutes, suggestion] = await Promise.all([
      this.blockerService.getSlaMinutesMap(),
      this.blockerService.resolveSuggestedOwner(req.user.id, {
        type,
        ownerNeededType,
        projectCode,
        waitingForFunction,
      }),
    ]);
    return {
      slaMinutes,
      suggestedOwner: suggestion.owner,
      reason: suggestion.reason,
      divisionLabel: suggestion.divisionLabel,
      routingNote: suggestion.routingNote,
    };
  }

  @Get('aging')
  async getEscalationAgingMetrics(@Req() req: any) {
    return this.blockerService.getEscalationAgingMetrics(req.user?.id);
  }

  @Get()
  async getBlockerQueue(
    @Req() req: any,
    @Query('status') status?: BlockerStatus,
    @Query('mine') mine?: string,
  ) {
    const filters: any = {};
    if (status) filters.status = status;
    if (mine === 'assigned') filters.assignedOwnerId = req.user.id;
    if (mine === 'raised') filters.raisedByUserId = req.user.id;
    if (mine === 'invited') filters.invitedHelperUserId = req.user.id;

    return this.blockerService.getBlockerQueue(filters, req.user?.id);
  }

  @Post(':id/acknowledge')
  async acknowledgeBlocker(@Req() req: any, @Param('id') id: string) {
    return this.blockerService.acknowledgeBlocker(req.user.id, id);
  }

  @Post(':id/resolve')
  async resolveBlocker(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ResolveBlockerDto,
  ) {
    return this.blockerService.resolveBlocker(req.user.id, id, dto);
  }

  @Post(':id/accept-risk')
  async acceptRiskBlocker(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: AcceptRiskBlockerDto,
  ) {
    return this.blockerService.acceptRiskBlocker(req.user.id, id, dto);
  }

  @Post(':id/close')
  async closeBlocker(@Req() req: any, @Param('id') id: string) {
    return this.blockerService.closeBlocker(req.user.id, id);
  }

  @Post(':id/reopen')
  async reopenBlocker(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ReopenBlockerDto,
  ) {
    return this.blockerService.reopenBlocker(req.user.id, id, dto);
  }

  @Post(':id/support')
  async addSupportContribution(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { actionTaken: string; resultNote: string },
  ) {
    return this.blockerService.addSupportContribution(
      req.user.id,
      id,
      body.actionTaken,
      body.resultNote,
    );
  }

  @Post(':id/invite-helpers')
  async inviteBlockerHelpers(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: InviteBlockerHelpersDto,
  ) {
    return this.blockerService.inviteBlockerHelpers(req.user.id, id, dto);
  }

  @Post(':id/support/:supportId/respond')
  async respondToSupportContribution(
    @Req() req: any,
    @Param('id') id: string,
    @Param('supportId') supportId: string,
    @Body() dto: RespondSupportContributionDto,
  ) {
    return this.blockerService.respondToSupportContribution(
      req.user.id,
      id,
      supportId,
      dto,
    );
  }

  @Post(':id/transfer-pic')
  async requestOrExecutePicTransfer(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: RequestPicTransferDto,
  ) {
    return this.blockerService.requestOrExecutePicTransfer(req.user.id, id, dto);
  }

  @Post(':id/transfer-pic/:requestId/respond')
  async respondToPicTransfer(
    @Req() req: any,
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() dto: RespondPicTransferDto,
  ) {
    return this.blockerService.respondToPicTransfer(req.user.id, id, requestId, dto);
  }

  @Post(':id/update')
  async updateBlockerViaPost(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBlockerDto,
  ) {
    return this.blockerService.updateBlocker(req.user.id, id, dto);
  }

  @Patch(':id')
  async updateBlocker(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBlockerDto,
  ) {
    return this.blockerService.updateBlocker(req.user.id, id, dto);
  }

  @Post(':id/delete')
  async deleteBlockerViaPost(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: DeleteBlockerDto,
  ) {
    return this.blockerService.deleteBlocker(req.user.id, id, dto);
  }

  @Post('escalation/evaluate')
  @UseGuards(RolesGuard)
  @Roles(CanonicalRole.SYSTEM_ADMIN, CanonicalRole.CEO_MANAGEMENT)
  async evaluateEscalationsNow() {
    return this.escalationWorker!.evaluateAndEscalateStalledBlockers();
  }

  @Patch(':id/sla-mode')
  async updateBlockerSlaModePatch(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBlockerSlaModeDto,
  ) {
    return this.blockerService.changeSlaClockMode(req.user.id, id, dto);
  }

  @Post(':id/sla-mode')
  async updateBlockerSlaModePost(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateBlockerSlaModeDto,
  ) {
    return this.blockerService.changeSlaClockMode(req.user.id, id, dto);
  }

  @Delete(':id')
  async deleteBlocker(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: DeleteBlockerDto,
  ) {
    return this.blockerService.deleteBlocker(req.user.id, id, dto);
  }
}
