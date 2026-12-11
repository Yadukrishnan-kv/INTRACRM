import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/error/failure.dart';
import '../../../core/error/result.dart';
import '../../../design_system/components/app_button.dart';
import '../../../design_system/components/app_error_view.dart';
import '../../../design_system/components/app_loading.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../../router/app_routes.dart';
import '../../auth/application/auth_controller.dart';
import '../../quotations/domain/quotation.dart' show minorToRupeesLabel;
import '../application/account_providers.dart';
import '../domain/account.dart';

class AccountDetailPage extends ConsumerStatefulWidget {
  const AccountDetailPage({super.key, required this.invoiceId});

  final String invoiceId;

  @override
  ConsumerState<AccountDetailPage> createState() => _AccountDetailPageState();
}

class _AccountDetailPageState extends ConsumerState<AccountDetailPage> {
  AccountDetail? _item;
  Failure? _failure;
  var _loading = true;
  String? _downloadingPaymentId;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    setState(() {
      _loading = true;
      _failure = null;
    });
    final result = await ref.read(accountApiProvider).detail(widget.invoiceId);
    if (!mounted) {
      return;
    }
    setState(() {
      _loading = false;
      if (result is Success) {
        _item = result.value.data;
      } else if (result is Err) {
        _failure = result.failure;
      }
    });
  }

  Future<void> _downloadReceipt(AccountPayment payment) async {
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
    final item = _item;
    final user = ref.watch(authControllerProvider).user;
    if (_loading) {
      return const AppScaffold(title: 'Invoice', body: AppLoading());
    }
    if (_failure != null || item == null) {
      return AppScaffold(
        title: 'Invoice',
        body: AppErrorView(failure: _failure ?? const UnexpectedFailure('Invoice not found')),
      );
    }
    final invoice = item.invoice;
    final canRecordPayment = user?.canRecordBillingPayment == true && invoice.balanceMinor > 0;
    return AppScaffold(
      title: invoice.invoiceNumber,
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          Text(
            [
              AccountPaymentStatuses.title(invoice.paymentStatus),
              minorToRupeesLabel(invoice.totalMinor),
              if (item.quotation?.customerName != null) item.quotation!.customerName!,
            ].join(' · '),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          Text('Details', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          if (item.quotation != null) ...[
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Quotation'),
              subtitle: Text(item.quotation!.quotationNumber),
              trailing: invoice.quotationId == null
                  ? null
                  : const Icon(Icons.chevron_right),
              onTap: invoice.quotationId == null
                  ? null
                  : () => context.push(AppRoutes.quotationDetailPath(invoice.quotationId!)),
            ),
            if (item.quotation!.assigneeName != null)
              ListTile(contentPadding: EdgeInsets.zero, title: const Text('Assignee'), subtitle: Text(item.quotation!.assigneeName!)),
            if (item.quotation!.wonAt != null)
              ListTile(contentPadding: EdgeInsets.zero, title: const Text('Won'), subtitle: Text(item.quotation!.wonAt!.substring(0, 10))),
          ],
          ListTile(contentPadding: EdgeInsets.zero, title: const Text('Total'), subtitle: Text(minorToRupeesLabel(invoice.totalMinor))),
          ListTile(contentPadding: EdgeInsets.zero, title: const Text('Balance due'), subtitle: Text(minorToRupeesLabel(invoice.balanceMinor))),
          if (invoice.issuedOn != null)
            ListTile(contentPadding: EdgeInsets.zero, title: const Text('Issued'), subtitle: Text(invoice.issuedOn!)),
          if (invoice.dueOn != null)
            ListTile(contentPadding: EdgeInsets.zero, title: const Text('Due by'), subtitle: Text(invoice.dueOn!)),
          const SizedBox(height: AppSpacing.lg),
          Text('Payments', style: Theme.of(context).textTheme.titleMedium),
          if (item.payments.isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 8), child: Text('No payments recorded yet.')),
          for (final payment in item.payments)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(minorToRupeesLabel(payment.amountMinor), style: const TextStyle(fontWeight: FontWeight.w700)),
                        Text(payment.paidOn),
                      ],
                    ),
                    Text(
                      [
                        AccountPaymentMethods.title(payment.method),
                        'Receipt ${payment.externalId}',
                      ].join(' · '),
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    if (payment.note?.trim().isNotEmpty == true) Text(payment.note!),
                    const SizedBox(height: AppSpacing.xs),
                    Row(
                      children: [
                        TextButton(
                          onPressed: _downloadingPaymentId == payment.id ? null : () => _downloadReceipt(payment),
                          child: Text(_downloadingPaymentId == payment.id ? 'Downloading…' : 'Download receipt'),
                        ),
                        if (user?.canRecordBillingPayment == true && payment.provider == 'manual')
                          TextButton(
                            onPressed: () async {
                              await context.push(AppRoutes.accountEditPaymentPath(invoice.id, payment.id));
                              await _reload();
                            },
                            child: const Text('Edit'),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: AppSpacing.lg),
          if (canRecordPayment)
            AppButton(
              label: 'Record payment',
              onPressed: () async {
                await context.push(AppRoutes.accountRecordPaymentPath(invoice.id));
                await _reload();
              },
            ),
        ],
      ),
    );
  }
}
