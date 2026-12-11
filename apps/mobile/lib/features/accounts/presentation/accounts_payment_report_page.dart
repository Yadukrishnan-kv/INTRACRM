import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/error/result.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../quotations/domain/quotation.dart' show minorToRupeesLabel;
import '../../reports/domain/report_date_range.dart';
import '../../reports/presentation/report_date_range_bar.dart';
import '../../reports/presentation/report_metric_card.dart';
import '../../reports/presentation/report_ranked_section.dart';
import '../application/account_providers.dart';
import '../domain/account.dart';
import '../domain/accounts_payment_report.dart';

class AccountsPaymentReportPage extends ConsumerStatefulWidget {
  const AccountsPaymentReportPage({super.key});

  @override
  ConsumerState<AccountsPaymentReportPage> createState() => _AccountsPaymentReportPageState();
}

class _AccountsPaymentReportPageState extends ConsumerState<AccountsPaymentReportPage> {
  ReportDateRange? _range;
  var _loading = true;
  String? _error;
  AccountsPaymentReport? _report;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final result = await ref.read(accountApiProvider).paymentReport(range: _range);
    if (!mounted) {
      return;
    }
    setState(() {
      _loading = false;
      switch (result) {
        case Success(:final value):
          _report = value.data;
        case Err(:final failure):
          _error = failure.message;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final report = _report;
    return AppScaffold(
      title: 'Accounts payment report',
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: ReportDateRangeBar(
              range: _range,
              onChanged: (range) {
                setState(() => _range = range);
                _load();
              },
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                ? Center(child: Text(_error!))
                : report == null
                ? const SizedBox.shrink()
                : RefreshIndicator(
                    onRefresh: _load,
                    child: ListView(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      children: [
                        Wrap(
                          spacing: AppSpacing.sm,
                          runSpacing: AppSpacing.sm,
                          children: [
                            ReportMetricCard(label: 'Payments', value: report.totals.count),
                            ReportMetricCard(
                              label: 'Total collected',
                              valueLabel: minorToRupeesLabel(report.totals.amountMinor),
                            ),
                            ReportMetricCard(
                              label: 'Average payment',
                              valueLabel: report.totals.averageMinor == null
                                  ? '—'
                                  : minorToRupeesLabel(report.totals.averageMinor!),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.lg),
                        ReportRankedSection(
                          title: 'By method',
                          icon: Icons.payment_outlined,
                          items: rankedBy(
                            report.byMethod,
                            label: (row) => AccountPaymentMethods.title(row.method),
                            count: (row) => row.count,
                            valueLabel: (row) => minorToRupeesLabel(row.amountMinor),
                          ),
                        ),
                        ReportRankedSection(
                          title: 'By invoice status',
                          icon: Icons.fact_check_outlined,
                          items: rankedBy(
                            report.byInvoiceStatus,
                            label: (row) => AccountPaymentStatuses.title(row.status),
                            count: (row) => row.count,
                            valueLabel: (row) => minorToRupeesLabel(row.amountMinor),
                          ),
                        ),
                        ReportRankedSection(
                          title: 'By assignee',
                          icon: Icons.badge_outlined,
                          items: rankedBy(
                            report.byAssignee,
                            label: (row) => row.name ?? 'Unassigned',
                            count: (row) => row.count,
                            valueLabel: (row) => minorToRupeesLabel(row.amountMinor),
                          ),
                        ),
                        if (report.byMonth.isNotEmpty)
                          ReportRankedSection(
                            title: 'By month',
                            icon: Icons.calendar_month_outlined,
                            items: rankedBy(
                              report.byMonth,
                              label: (row) => row.month,
                              count: (row) => row.count,
                              valueLabel: (row) => minorToRupeesLabel(row.amountMinor),
                            ),
                          ),
                      ],
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}
