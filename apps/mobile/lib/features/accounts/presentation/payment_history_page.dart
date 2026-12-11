import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/error/result.dart';
import '../../../design_system/components/app_async_body.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../../router/app_routes.dart';
import '../../quotations/domain/quotation.dart' show minorToRupeesLabel;
import '../application/account_providers.dart';
import '../domain/account.dart';

class PaymentHistoryPage extends ConsumerStatefulWidget {
  const PaymentHistoryPage({super.key});

  @override
  ConsumerState<PaymentHistoryPage> createState() => _PaymentHistoryPageState();
}

class _PaymentHistoryPageState extends ConsumerState<PaymentHistoryPage> {
  final _search = TextEditingController();
  String? _downloadingPaymentId;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _downloadReceipt(AccountPaymentRow payment) async {
    setState(() => _downloadingPaymentId = payment.id);
    final result = await ref.read(accountApiProvider).receiptPdf(payment.id);
    if (!mounted) {
      return;
    }
    setState(() => _downloadingPaymentId = null);
    if (result is Err) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(result.failure.message)));
      return;
    }
    if (result is Success<List<int>>) {
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}/${payment.externalId}.pdf');
      await file.writeAsBytes(result.value, flush: true);
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(file.path, mimeType: 'application/pdf')],
          text: 'Receipt ${payment.externalId}: ${minorToRupeesLabel(payment.amountMinor)}',
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final asyncPage = ref.watch(paymentHistoryProvider);
    final method = ref.watch(paymentHistoryProvider.notifier).method;

    return AppScaffold(
      title: 'Payment history',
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
              onChanged: (value) => ref.read(paymentHistoryProvider.notifier).setQuery(value),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: Wrap(
              spacing: 8,
              children: [
                FilterChip(
                  label: const Text('All methods'),
                  selected: method == null,
                  onSelected: (_) => ref.read(paymentHistoryProvider.notifier).setMethod(null),
                ),
                for (final m in AccountPaymentMethods.all)
                  FilterChip(
                    label: Text(AccountPaymentMethods.title(m)),
                    selected: method == m,
                    onSelected: (_) => ref.read(paymentHistoryProvider.notifier).setMethod(m),
                  ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(paymentHistoryProvider.notifier).refresh(),
              child: AppAsyncBody(
                asyncValue: asyncPage,
                isEmpty: (page) => page.items.isEmpty,
                emptyTitle: 'No payments',
                emptyMessage: 'Payments appear here once recorded against an invoice.',
                builder: (page) {
                  final extra = page.page.hasMore ? 1 : 0;
                  return NotificationListener<ScrollNotification>(
                    onNotification: (notification) {
                      if (notification.metrics.extentAfter < 240) {
                        ref.read(paymentHistoryProvider.notifier).loadMore();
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
                        final p = page.items[index];
                        return ListTile(
                          title: Text(minorToRupeesLabel(p.amountMinor)),
                          subtitle: Text(
                            [
                              p.invoiceNumber,
                              if (p.customerName != null) p.customerName!,
                              AccountPaymentMethods.title(p.method),
                              p.paidOn,
                            ].join(' · '),
                          ),
                          trailing: _downloadingPaymentId == p.id
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                )
                              : IconButton(
                                  icon: const Icon(Icons.receipt_outlined),
                                  tooltip: 'Receipt',
                                  onPressed: () => _downloadReceipt(p),
                                ),
                          onTap: () => context.push(AppRoutes.accountDetailPath(p.invoiceId)),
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
