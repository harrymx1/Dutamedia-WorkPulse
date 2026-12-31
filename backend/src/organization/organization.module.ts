import { Global, Module } from '@nestjs/common';
import { DivisionService } from './services/division.service';
import { PositionService } from './services/position.service';
import { OrganizationService } from './services/organization.service';
import { ProjectAuthorityService } from './services/project-authority.service';
import { TemporaryReviewerService } from './services/temporary-reviewer.service';
import { ScopeResolverService } from './services/scope-resolver.service';
import { DivisionController } from './controllers/division.controller';
import { PositionController } from './controllers/position.controller';
import { OrganizationController } from './controllers/organization.controller';
import { ProjectAuthorityController } from './controllers/project-authority.controller';
import { TemporaryReviewerController } from './controllers/temporary-reviewer.controller';
import { AuthModule } from '../auth/auth.module';

@Global()
@Module({
  imports: [AuthModule],
  controllers: [
    DivisionController,
    PositionController,
    OrganizationController,
    ProjectAuthorityController,
    TemporaryReviewerController,
  ],
  providers: [
    DivisionService,
    PositionService,
    OrganizationService,
    ProjectAuthorityService,
    TemporaryReviewerService,
    ScopeResolverService,
  ],
  exports: [
    DivisionService,
    PositionService,
    OrganizationService,
    ProjectAuthorityService,
    TemporaryReviewerService,
    ScopeResolverService,
  ],
})
export class OrganizationModule {}

