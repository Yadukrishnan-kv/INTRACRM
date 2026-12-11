import { P } from '../../auth/permissions';
import { guarded, type FeatureModule } from '../types';
import { AccountDetailPage } from './AccountDetailPage';
import { AccountsPage } from './AccountsPage';
import { PaymentsPage } from './PaymentsPage';

export const accountsModule: FeatureModule = {
  routes: [
    { path: 'accounts', element: guarded([P.billingRead], <AccountsPage />) },
    { path: 'accounts/payments', element: guarded([P.billingRead], <PaymentsPage />) },
    { path: 'accounts/:invoiceId', element: guarded([P.billingRead], <AccountDetailPage />) },
  ],
  nav: [
    { to: '/accounts', label: 'Accounts', section: 'Sales', anyOf: [P.billingRead], order: 15, end: true },
    { to: '/accounts/payments', label: 'Payment history', section: 'Sales', anyOf: [P.billingRead], order: 16 },
  ],
};
