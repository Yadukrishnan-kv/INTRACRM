import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../../../common/auth/current-user.decorator';
import { RequirePermissions } from '../../../../common/auth/require-permissions.decorator';
import { PaymentsReportQuery } from '../../../billing/interface/http/dto/billing.dto';
import { PERMISSION } from '../../../identity/domain/system-roles';
import { QuotationsService } from '../../../quotations/application/quotations.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class AccountsPaymentReportController {
  constructor(private readonly quotations: QuotationsService) {}

  @Get('accounts-payments')
  @RequirePermissions(PERMISSION.billingRead)
  report(@CurrentUser() actor: AuthUser, @Query() query: PaymentsReportQuery) {
    return this.quotations.paymentsReport(actor, query);
  }
}
