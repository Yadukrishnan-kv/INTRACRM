import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../design_system/components/app_async_body.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../../l10n/app_strings.dart';
import '../../../router/app_routes.dart';
import '../../auth/application/auth_controller.dart';
import '../../leads/application/lead_list_controller.dart';
import '../../leads/domain/lead.dart';
import '../application/timeline_providers.dart';
import '../domain/timeline_models.dart';

class TimelinePage extends ConsumerStatefulWidget {
  const TimelinePage({super.key});

  @override
  ConsumerState<TimelinePage> createState() => _TimelinePageState();
}

class _TimelinePageState extends ConsumerState<TimelinePage> {
  Future<void> _pickDay() async {
    final current = ref.read(timelineDayFilterProvider);
    final picked = await showDatePicker(
      context: context,
      initialDate: current ?? DateTime.now(),
      firstDate: DateTime.now().subtract(const Duration(days: 365 * 2)),
      lastDate: DateTime.now(),
    );
    if (picked != null) {
      ref.read(timelineDayFilterProvider.notifier).state = DateTime(picked.year, picked.month, picked.day);
    }
  }

  @override
  Widget build(BuildContext context) {
    final feed = ref.watch(timelineFeedProvider);
    final eventCode = ref.watch(timelineEventFilterProvider);
    final membershipId = ref.watch(timelineEmployeeFilterProvider);
    final day = ref.watch(timelineDayFilterProvider);
    // Same gate /leads/lookups uses server-side, so the picker matches who can
    // actually read it (an Admin/Founder-only gate would hide this from Sales/
    // Business Managers, who can read the tenant-wide timeline).
    final canFilterByEmployee = ref.watch(authControllerProvider).user?.canReadLead ?? false;
    final staff = canFilterByEmployee
        ? ref.watch(leadStaffOptionsProvider).asData?.value ?? const <LeadStaffOption>[]
        : const <LeadStaffOption>[];
    final summary = membershipId != null
        ? ref.watch(timelineSummaryProvider).asData?.value ?? const <TimelineSummaryItem>[]
        : const <TimelineSummaryItem>[];
    return AppScaffold(
      title: AppStrings.timeline,
      body: Column(
        children: [
          if (canFilterByEmployee && staff.isNotEmpty || day != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
              child: Row(
                children: [
                  if (canFilterByEmployee && staff.isNotEmpty)
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        initialValue: membershipId,
                        isExpanded: true,
                        decoration: const InputDecoration(labelText: 'Employee', isDense: true),
                        items: [
                          const DropdownMenuItem(value: null, child: Text('All employees')),
                          for (final s in staff)
                            DropdownMenuItem(
                              value: s.id,
                              child: Text(s.designation == null ? s.fullName : '${s.fullName} · ${s.designation}'),
                            ),
                        ],
                        onChanged: (value) => ref.read(timelineEmployeeFilterProvider.notifier).state = value,
                      ),
                    ),
                  const SizedBox(width: AppSpacing.sm),
                  OutlinedButton.icon(
                    onPressed: _pickDay,
                    icon: const Icon(Icons.event, size: 18),
                    label: Text(day == null ? 'Day' : '${day.year}-${day.month.toString().padLeft(2, '0')}-${day.day.toString().padLeft(2, '0')}'),
                  ),
                  if (membershipId != null || day != null)
                    IconButton(
                      tooltip: 'Clear',
                      icon: const Icon(Icons.close),
                      onPressed: () {
                        ref.read(timelineEmployeeFilterProvider.notifier).state = null;
                        ref.read(timelineDayFilterProvider.notifier).state = null;
                      },
                    ),
                ],
              ),
            ),
          if (membershipId != null && summary.isNotEmpty)
            SizedBox(
              height: 40,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
                children: [
                  for (final s in summary)
                    Padding(
                      padding: const EdgeInsets.only(right: AppSpacing.xs),
                      child: Chip(label: Text('${s.title}: ${s.count}')),
                    ),
                ],
              ),
            ),
          SizedBox(
            height: 52,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: AppSpacing.xs),
                  child: FilterChip(
                    label: const Text('All'),
                    selected: eventCode == null,
                    onSelected: (_) => ref.read(timelineEventFilterProvider.notifier).state = null,
                  ),
                ),
                for (final item in timelineCatalog)
                  Padding(
                    padding: const EdgeInsets.only(right: AppSpacing.xs),
                    child: FilterChip(
                      label: Text(item.title),
                      selected: eventCode == item.code,
                      onSelected: (_) => ref.read(timelineEventFilterProvider.notifier).state = item.code,
                    ),
                  ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(timelineFeedProvider.notifier).refresh(),
              child: AppAsyncBody(
                asyncValue: feed,
                isEmpty: (page) => page.items.isEmpty,
                emptyTitle: membershipId != null || day != null ? 'No matching activities' : 'No timeline events',
                emptyMessage: membershipId != null || day != null
                    ? 'No activities match these filters.'
                    : 'Lead changes, follow-ups, quotations, and visits appear here.',
                builder: (page) {
                  final extra = page.page.hasMore ? 1 : 0;
                  return NotificationListener<ScrollNotification>(
                    onNotification: (notification) {
                      if (notification.metrics.extentAfter < 240) {
                        ref.read(timelineFeedProvider.notifier).loadMore();
                      }
                      return false;
                    },
                    child: ListView.separated(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      itemCount: page.items.length + extra,
                      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.sm),
                      itemBuilder: (context, index) {
                        if (index >= page.items.length) {
                          return const Padding(
                            padding: EdgeInsets.symmetric(vertical: 16),
                            child: Center(child: CircularProgressIndicator()),
                          );
                        }
                        return TimelineTile(
                          event: page.items[index],
                          showLead: true,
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

class TimelineTile extends StatelessWidget {
  const TimelineTile({super.key, required this.event, this.showLead = true});

  final TimelineEvent event;
  final bool showLead;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        leading: CircleAvatar(child: Icon(_iconFor(event.eventCode), size: 20)),
        title: Text(event.title),
        subtitle: Text(
          [
            if (showLead) '${event.leadNumber} · ${event.leadLabel}',
            if (event.actorName != null) event.actorName!,
            event.occurredAt.toLocal().toString(),
            if (event.body != null) event.body!,
          ].join('\n'),
        ),
        isThreeLine: true,
        onTap: showLead && event.leadId.isNotEmpty
            ? () => context.push(AppRoutes.leadDetailPath(event.leadId))
            : null,
      ),
    );
  }
}

IconData _iconFor(String code) {
  return switch (code) {
    'lead_created' => Icons.person_add_alt_1_outlined,
    'lead_updated' => Icons.edit_outlined,
    'status_changed' => Icons.swap_horiz,
    'follow_up_added' => Icons.event_available_outlined,
    'quotation_sent' => Icons.request_quote_outlined,
    'site_visit_added' => Icons.location_on_outlined,
    'warranty_issued' => Icons.verified_outlined,
    'call_started' => Icons.call_outlined,
    'whatsapp_sent' => Icons.chat_outlined,
    'sms_sent' => Icons.sms_outlined,
    'customer_synced' => Icons.sync_alt,
    'invoice_synced' => Icons.receipt_long_outlined,
    'payment_received' => Icons.payments_outlined,
    _ => Icons.timeline,
  };
}
