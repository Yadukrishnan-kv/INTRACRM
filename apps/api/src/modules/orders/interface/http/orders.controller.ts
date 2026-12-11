import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../../../common/auth/current-user.decorator';
import { RequirePermissions } from '../../../../common/auth/require-permissions.decorator';
import { PERMISSION } from '../../../identity/domain/system-roles';
import { OrdersService } from '../../application/orders.service';
import { OrderListQuery, UpdateOrderRequest } from './dto/order.dto';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @RequirePermissions(PERMISSION.billingRead)
  list(@CurrentUser() actor: AuthUser, @Query() query: OrderListQuery) {
    return this.orders.list(actor, query);
  }

  @Get(':orderId')
  @RequirePermissions(PERMISSION.billingRead)
  get(@CurrentUser() actor: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.orders.get(actor, orderId);
  }

  @Patch(':orderId')
  @RequirePermissions(PERMISSION.billingPaymentRecord)
  update(
    @CurrentUser() actor: AuthUser,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: UpdateOrderRequest,
  ) {
    return this.orders.update(actor, orderId, dto);
  }
}
