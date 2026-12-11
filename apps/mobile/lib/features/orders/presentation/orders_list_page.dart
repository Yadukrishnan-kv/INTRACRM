import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../design_system/components/app_async_body.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/components/premium_ui.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../../router/app_routes.dart';
import '../../quotations/domain/quotation.dart' show minorToRupeesLabel;
import '../application/orders_providers.dart';

const List<(String?, String)> _filters = [
  (null, 'All'),
  ('overdue', 'Overdue'),
  ('due_today', 'Due Today'),
  ('upcoming', 'Upcoming'),
  ('unscheduled', 'Not scheduled'),
  ('delivered', 'Delivered'),
];

class OrdersListPage extends ConsumerStatefulWidget {
  const OrdersListPage({super.key});

  @override
  ConsumerState<OrdersListPage> createState() => _OrdersListPageState();
}

class _OrdersListPageState extends ConsumerState<OrdersListPage> {
  final _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final asyncOrders = ref.watch(orderListProvider);
    final deliveryState = ref.watch(orderListProvider.notifier).deliveryState;

    return AppScaffold(
      title: 'Orders',
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: TextField(
              controller: _search,
              decoration: const InputDecoration(
                hintText: 'Search by quotation, invoice, or customer',
                prefixIcon: Icon(Icons.search),
                isDense: true,
              ),
              onChanged: (value) => ref.read(orderListProvider.notifier).setQuery(value),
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
                    selected: deliveryState == filter.$1,
                    onSelected: (_) => ref.read(orderListProvider.notifier).setDeliveryState(filter.$1),
                  ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(orderListProvider.notifier).refresh(),
              child: AppAsyncBody(
                asyncValue: asyncOrders,
                isEmpty: (items) => items.isEmpty,
                emptyTitle: 'No orders',
                emptyMessage: 'Orders appear here once a quotation is marked Won.',
                builder: (items) {
                  return ListView.separated(
                    itemCount: items.length,
                    separatorBuilder: (_, _) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final order = items[index];
                      return ListTile(
                        title: Text(order.quotationNumber),
                        subtitle: Text(
                          [
                            if (order.customerName != null) order.customerName!,
                            if (order.assigneeName != null) order.assigneeName!,
                            minorToRupeesLabel(order.totalMinor),
                          ].join(' · '),
                        ),
                        trailing: StatusBadge(label: order.countdown.label),
                        onTap: () async {
                          await context.push(AppRoutes.orderDetailPath(order.id));
                          await ref.read(orderListProvider.notifier).refresh();
                        },
                      );
                    },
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
