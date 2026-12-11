import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../design_system/components/app_async_body.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../../router/app_routes.dart';
import '../../quotations/domain/quotation.dart' show minorToRupeesLabel;
import '../application/account_providers.dart';
import '../domain/account.dart';

const List<(String?, String)> _filters = [
  (null, 'All'),
  ('unpaid', 'Unpaid'),
  ('partial', 'Partial'),
  ('paid', 'Paid'),
  ('overdue', 'Overdue'),
];

class AccountsListPage extends ConsumerStatefulWidget {
  const AccountsListPage({super.key});

  @override
  ConsumerState<AccountsListPage> createState() => _AccountsListPageState();
}

class _AccountsListPageState extends ConsumerState<AccountsListPage> {
  final _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final asyncPage = ref.watch(accountListProvider);
    final paymentStatus = ref.watch(accountListProvider.notifier).paymentStatus;

    return AppScaffold(
      title: 'Accounts',
      actions: [
        IconButton(
          icon: const Icon(Icons.receipt_long_outlined),
          tooltip: 'Payment history',
          onPressed: () => context.push(AppRoutes.paymentHistory),
        ),
      ],
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: TextField(
              controller: _search,
              decoration: const InputDecoration(
                hintText: 'Search by invoice or customer',
                prefixIcon: Icon(Icons.search),
                isDense: true,
              ),
              onChanged: (value) => ref.read(accountListProvider.notifier).setQuery(value),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: Wrap(
              spacing: 8,
              children: [
                for (final filter in _filters)
                  FilterChip(
                    label: Text(filter.$2),
                    selected: paymentStatus == filter.$1,
                    onSelected: (_) => ref.read(accountListProvider.notifier).setPaymentStatus(filter.$1),
                  ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(accountListProvider.notifier).refresh(),
              child: AppAsyncBody(
                asyncValue: asyncPage,
                isEmpty: (page) => page.items.isEmpty,
                emptyTitle: 'No invoices',
                emptyMessage: 'Invoices appear here once a quotation is won.',
                builder: (page) {
                  final extra = page.page.hasMore ? 1 : 0;
                  return NotificationListener<ScrollNotification>(
                    onNotification: (notification) {
                      if (notification.metrics.extentAfter < 240) {
                        ref.read(accountListProvider.notifier).loadMore();
                      }
                      return false;
                    },
                    child: ListView.separated(
                      itemCount: page.items.length + extra,
                      separatorBuilder: (_, _) => const Divider(height: 1),
                      itemBuilder: (context, index) {
                        if (index >= page.items.length) {
                          return const Padding(
                            padding: EdgeInsets.symmetric(vertical: 16),
                            child: Center(child: CircularProgressIndicator()),
                          );
                        }
                        final inv = page.items[index];
                        return ListTile(
                          title: Text(inv.invoiceNumber),
                          subtitle: Text(
                            [
                              AccountPaymentStatuses.title(inv.paymentStatus),
                              if (inv.customerName != null) inv.customerName!,
                              '${minorToRupeesLabel(inv.totalMinor)} total',
                              '${minorToRupeesLabel(inv.balanceMinor)} due',
                            ].join(' · '),
                          ),
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () async {
                            await context.push(AppRoutes.accountDetailPath(inv.id));
                            await ref.read(accountListProvider.notifier).refresh();
                          },
                        );
                      },
                    ),
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }
}
