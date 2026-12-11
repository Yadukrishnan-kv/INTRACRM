import { P } from '../../auth/permissions';
import { guarded, type FeatureModule } from '../types';
import { OrdersPage } from './OrdersPage';

export const ordersModule: FeatureModule = {
  routes: [{ path: 'orders', element: guarded([P.billingRead], <OrdersPage />) }],
  nav: [{ to: '/orders', label: 'Orders', section: 'Sales', anyOf: [P.billingRead], order: 17 }],
};
