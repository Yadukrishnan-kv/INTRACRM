import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/error/result.dart';
import '../../../core/network/api_envelope.dart';
import '../../../design_system/components/app_async_body.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../../features/auth/application/auth_controller.dart';
import '../../../l10n/app_strings.dart';
import '../../../router/app_routes.dart';
import '../application/target_providers.dart';
import '../domain/target.dart';

class TargetListPage extends ConsumerWidget {
  const TargetListPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncPage = ref.watch(targetListProvider);
    final progress = ref.watch(targetProgressProvider);
    final filter = ref.watch(targetListProvider.notifier).filter;
    final month = ref.watch(targetListProvider.notifier).month;
    final currentMonth = TargetMonths.current();
    final canManage = ref.watch(authControllerProvider).user?.canManageTarget == true;
    final dash = progress.asData?.value;
    final board = dash is Success<TargetProgressDashboard> ? dash.value : null;

    return AppScaffold(
      title: AppStrings.targets,
      floatingActionButton: canManage
          ? FloatingActionButton(
              heroTag: 'fab-targets',
              onPressed: () async {
                await context.push(AppRoutes.targetCreate);
                await _refresh(ref);
              },
              child: const Icon(Icons.add),
            )
          : null,
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: _MonthPicker(
              month: month ?? currentMonth,
              onPick: (value) => ref.read(targetListProvider.notifier).setMonth(
                value == currentMonth ? null : value,
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: _ReportHeadline(
              title: 'Sales Achievement Target',
              caption: 'Counted the moment an order is confirmed — billing not required.',
              metricCode: 'sales_achievement',
              month: month ?? currentMonth,
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: _ReportHeadline(
              title: 'Billing Target',
              caption: 'Based on bills actually generated — used for incentive calculations.',
              metricCode: 'revenue',
              month: month ?? currentMonth,
            ),
          ),
          if (board != null && (month == null || month == currentMonth))
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
              child: _ProgressWidgets(
                dashboard: board,
                selected: filter.hasProduct
                    ? TargetKinds.product
                    : filter.hasCategory
                    ? TargetKinds.category
                    : filter.scopeType == TargetKinds.team
                    ? TargetKinds.team
                    : filter.periodType,
                onSelect: (code) {
                  ref.read(targetListProvider.notifier).apply(switch (code) {
                    TargetKinds.product => const TargetListFilter(hasProduct: true),
                    TargetKinds.category => const TargetListFilter(hasCategory: true),
                    TargetKinds.team => const TargetListFilter(scopeType: TargetKinds.team),
                    TargetKinds.monthly => const TargetListFilter(periodType: TargetKinds.monthly),
                    TargetKinds.daily => const TargetListFilter(periodType: TargetKinds.daily),
                    _ => const TargetListFilter(),
                  });
                },
              ),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: Wrap(
              spacing: 8,
              children: [
                FilterChip(
                  label: const Text('All'),
                  selected: filter.periodType == null &&
                      filter.scopeType == null &&
                      !filter.hasProduct &&
                      !filter.hasCategory,
                  onSelected: (_) => ref.read(targetListProvider.notifier).apply(const TargetListFilter()),
                ),
                FilterChip(
                  label: const Text('Monthly'),
                  selected: filter.periodType == TargetKinds.monthly,
                  onSelected: (_) => ref.read(targetListProvider.notifier).apply(
                    const TargetListFilter(periodType: TargetKinds.monthly),
                  ),
                ),
                FilterChip(
                  label: const Text('Daily'),
                  selected: filter.periodType == TargetKinds.daily,
                  onSelected: (_) => ref.read(targetListProvider.notifier).apply(
                    const TargetListFilter(periodType: TargetKinds.daily),
                  ),
                ),
                FilterChip(
                  label: const Text('Team'),
                  selected: filter.scopeType == TargetKinds.team,
                  onSelected: (_) => ref.read(targetListProvider.notifier).apply(
                    const TargetListFilter(scopeType: TargetKinds.team),
                  ),
                ),
                FilterChip(
                  label: const Text('Product'),
                  selected: filter.hasProduct,
                  onSelected: (_) => ref.read(targetListProvider.notifier).apply(
                    const TargetListFilter(hasProduct: true),
                  ),
                ),
                FilterChip(
                  label: const Text('Category'),
                  selected: filter.hasCategory,
                  onSelected: (_) => ref.read(targetListProvider.notifier).apply(
                    const TargetListFilter(hasCategory: true),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => _refresh(ref),
              child: AppAsyncBody(
                asyncValue: asyncPage,
                isEmpty: (page) => page.items.isEmpty,
                emptyTitle: 'No targets',
                emptyMessage: 'Set a monthly, daily, team, product, or category target to track live progress.',
                builder: (page) {
                  final extra = page.page.hasMore ? 1 : 0;
                  return NotificationListener<ScrollNotification>(
                    onNotification: (notification) {
                      if (notification.metrics.extentAfter < 240) {
                        ref.read(targetListProvider.notifier).loadMore();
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
                        final item = page.items[index];
                        return ListTile(
                          title: Text(item.displayTitle),
                          subtitle: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                [
                                  item.periodLabel,
                                  item.percentLabel,
                                  'Bal ${item.balanceLabel}',
                                  'Need ${item.dailyRequiredLabel}/day',
                                  item.forecastLabel,
                                ].join(' · '),
                              ),
                              const SizedBox(height: 6),
                              LinearProgressIndicator(value: item.fraction),
                            ],
                          ),
                          isThreeLine: true,
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () async {
                            await context.push(AppRoutes.targetDetailPath(item.id));
                            await _refresh(ref);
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

  Future<void> _refresh(WidgetRef ref) async {
    await ref.read(targetListProvider.notifier).refresh();
    await ref.read(targetProgressProvider.notifier).refresh();
  }
}

class _ProgressWidgets extends StatelessWidget {
  const _ProgressWidgets({
    required this.dashboard,
    required this.selected,
    required this.onSelect,
  });

  final TargetProgressDashboard dashboard;
  final String? selected;
  final ValueChanged<String> onSelect;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        Chip(label: Text('On track ${dashboard.onTrack}')),
        Chip(label: Text('Behind ${dashboard.behind}')),
        _StatChip(
          label: 'Monthly',
          value: '${dashboard.month.items.length}',
          selected: selected == TargetKinds.monthly,
          onTap: () => onSelect(TargetKinds.monthly),
        ),
        _StatChip(
          label: 'Daily',
          value: '${dashboard.today.items.length}',
          selected: selected == TargetKinds.daily,
          onTap: () => onSelect(TargetKinds.daily),
        ),
        _StatChip(
          label: 'Team',
          value: '${dashboard.teams.length}',
          selected: selected == TargetKinds.team,
          onTap: () => onSelect(TargetKinds.team),
        ),
        _StatChip(
          label: 'Product',
          value: '${dashboard.products.length}',
          selected: selected == TargetKinds.product,
          onTap: () => onSelect(TargetKinds.product),
        ),
      ],
    );
  }
}

class _StatChip extends StatelessWidget {
  const _StatChip({
    required this.label,
    required this.value,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final String value;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ActionChip(
      label: Text('$label $value'),
      onPressed: onTap,
      avatar: selected ? const Icon(Icons.check, size: 16) : null,
    );
  }
}

/// Month dropdown for the Targets list — defaults to the current month, with
/// the last 12 months offered in a bottom sheet (mirrors the web's select).
class _MonthPicker extends StatelessWidget {
  const _MonthPicker({required this.month, required this.onPick});

  final String month;
  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) {
    final options = TargetMonths.options();
    final label = options.firstWhere(
      (o) => o.$1 == month,
      orElse: () => (month, month),
    ).$2;
    return Align(
      alignment: Alignment.centerLeft,
      child: OutlinedButton.icon(
        onPressed: () async {
          final picked = await showModalBottomSheet<String>(
            context: context,
            builder: (context) {
              return SafeArea(
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    for (final option in options)
                      ListTile(
                        title: Text(option.$2),
                        trailing: option.$1 == month ? const Icon(Icons.check) : null,
                        onTap: () => Navigator.pop(context, option.$1),
                      ),
                  ],
                ),
              );
            },
          );
          if (picked != null) {
            onPick(picked);
          }
        },
        icon: const Icon(Icons.calendar_month_outlined, size: 18),
        label: Text(label),
      ),
    );
  }
}

/// Company-wide target vs. actual for one metric — the headline card at the
/// top of Targets (mirrors the web's ReportHeadline).
class _ReportHeadline extends ConsumerStatefulWidget {
  const _ReportHeadline({
    required this.title,
    required this.caption,
    required this.metricCode,
    required this.month,
  });

  final String title;
  final String caption;
  final String metricCode;
  final String month;

  @override
  ConsumerState<_ReportHeadline> createState() => _ReportHeadlineState();
}

class _ReportHeadlineState extends ConsumerState<_ReportHeadline> {
  Target? _item;
  var _loading = true;
  var _hasData = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant _ReportHeadline oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.month != widget.month) {
      _load();
    }
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final result = await ref.read(targetApiProvider).list(
      scopeType: 'tenant',
      metricCode: widget.metricCode,
      month: widget.month,
      limit: 1,
    );
    if (!mounted) {
      return;
    }
    final items = result is Success<ApiSuccess<List<Target>>> ? result.value.data : const <Target>[];
    setState(() {
      _loading = false;
      _hasData = items.isNotEmpty;
      _item = items.isEmpty ? null : items.first;
    });
  }

  @override
  Widget build(BuildContext context) {
    final item = _item;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.title, style: Theme.of(context).textTheme.titleMedium),
            Text(widget.caption, style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: AppSpacing.sm),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 8),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (!_hasData || item == null)
              const Text('No company target set for this metric this month.')
            else ...[
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('${item.achievedLabel} / ${item.targetLabel}'),
                  Text(item.percentLabel, style: const TextStyle(fontWeight: FontWeight.w700)),
                ],
              ),
              const SizedBox(height: 4),
              LinearProgressIndicator(value: item.fraction),
              const SizedBox(height: 4),
              Text(item.forecastLabel, style: Theme.of(context).textTheme.bodySmall),
            ],
          ],
        ),
      ),
    );
  }
}
