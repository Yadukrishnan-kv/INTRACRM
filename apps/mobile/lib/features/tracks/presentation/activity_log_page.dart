import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/error/result.dart';
import '../../../design_system/components/app_async_body.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/components/confirm_dialog.dart';
import '../../../design_system/components/premium_ui.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../auth/application/auth_controller.dart';
import '../../reports/presentation/report_date_range_bar.dart';
import '../../staff/domain/staff_models.dart';
import '../application/activity_log_providers.dart';
import '../domain/track_catalog.dart';
import 'track_report_page.dart' show tracksApiProvider;

class ActivityLogPage extends ConsumerStatefulWidget {
  const ActivityLogPage({super.key});

  @override
  ConsumerState<ActivityLogPage> createState() => _ActivityLogPageState();
}

class _ActivityLogPageState extends ConsumerState<ActivityLogPage> {
  final _selected = <String>{};
  var _deleting = false;

  void _toggle(String id) {
    setState(() {
      if (!_selected.remove(id)) {
        _selected.add(id);
      }
    });
  }

  Future<void> _pickStaff() async {
    final filter = ref.read(activityLogProvider.notifier).filter;
    final options = ref.read(activityStaffOptionsProvider).asData?.value ?? const <StaffMember>[];
    final picked = await showModalBottomSheet<String?>(
      context: context,
      showDragHandle: true,
      builder: (sheetContext) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            ListTile(
              leading: const Icon(Icons.groups_outlined),
              title: const Text('All staff'),
              onTap: () => Navigator.pop(sheetContext, ''),
            ),
            for (final member in options)
              ListTile(
                leading: InitialsAvatar(name: member.fullName, size: 32),
                title: Text(member.fullName),
                subtitle: member.designation == null ? null : Text(member.designation!),
                onTap: () => Navigator.pop(sheetContext, member.id),
              ),
          ],
        ),
      ),
    );
    if (picked != null) {
      await ref
          .read(activityLogProvider.notifier)
          .apply(filter.copyWith(actorId: picked.isEmpty ? null : picked));
    }
  }

  Future<void> _deleteSelected() async {
    final confirmed = await showConfirmDialog(
      context,
      title: 'Delete activity log entries',
      message:
          'Permanently delete ${_selected.length} selected ${_selected.length == 1 ? 'entry' : 'entries'}? '
          'This cannot be undone.',
      confirmLabel: 'Delete',
    );
    if (!confirmed) {
      return;
    }
    setState(() => _deleting = true);
    final ids = _selected.toList();
    final result = await ref.read(tracksApiProvider).bulkDelete(ids);
    if (!mounted) {
      return;
    }
    setState(() => _deleting = false);
    if (result is Success) {
      await ref.read(activityLogProvider.notifier).removeLocally(_selected);
      setState(_selected.clear);
      await ref.read(activityLogProvider.notifier).refresh();
    } else if (result is Err) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(result.failure.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final canManage = ref.watch(authControllerProvider).user?.canManageAudit == true;
    final asyncPage = ref.watch(activityLogProvider);
    final filter = ref.watch(activityLogProvider.notifier).filter;
    final catalog = ref.watch(activityCatalogProvider).asData?.value ?? const TrackCatalog();

    return AppScaffold(
      title: 'Activity log',
      actions: [
        if (canManage && _selected.isNotEmpty)
          IconButton(
            icon: _deleting
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.delete_outline),
            tooltip: 'Delete selected (${_selected.length})',
            onPressed: _deleting ? null : _deleteSelected,
          ),
      ],
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: ReportDateRangeBar(
              range: filter.range,
              onChanged: (range) => ref.read(activityLogProvider.notifier).apply(filter.copyWith(range: range)),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: Row(
              children: [
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: filter.action,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Action', isDense: true),
                    items: [
                      const DropdownMenuItem(value: null, child: Text('All actions')),
                      for (final a in catalog.actions)
                        DropdownMenuItem(value: a.action, child: Text(a.name)),
                    ],
                    onChanged: (value) =>
                        ref.read(activityLogProvider.notifier).apply(filter.copyWith(action: value)),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: filter.resourceType,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Resource', isDense: true),
                    items: [
                      const DropdownMenuItem(value: null, child: Text('All resources')),
                      for (final r in catalog.resources)
                        DropdownMenuItem(value: r, child: Text(trackResourceLabel(r))),
                    ],
                    onChanged: (value) =>
                        ref.read(activityLogProvider.notifier).apply(filter.copyWith(resourceType: value)),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.sm, AppSpacing.md, 0),
            child: SectionCard(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              child: ListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                leading: const Icon(Icons.person_outline),
                title: Text(
                  filter.actorId == null
                      ? 'All staff'
                      : (ref.watch(activityStaffOptionsProvider).asData?.value ?? const <StaffMember>[])
                                .where((m) => m.id == filter.actorId)
                                .map((m) => m.fullName)
                                .firstOrNull ??
                            'All staff',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                trailing: const Icon(Icons.arrow_drop_down),
                onTap: _pickStaff,
              ),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.read(activityLogProvider.notifier).refresh(),
              child: AppAsyncBody(
                asyncValue: asyncPage,
                isEmpty: (page) => page.items.isEmpty,
                emptyTitle: 'No activity',
                emptyMessage: 'No activity matches these filters.',
                builder: (page) {
                  final extra = page.page.hasMore ? 1 : 0;
                  return NotificationListener<ScrollNotification>(
                    onNotification: (notification) {
                      if (notification.metrics.extentAfter < 240) {
                        ref.read(activityLogProvider.notifier).loadMore();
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
                        final row = page.items[index];
                        return ListTile(
                          leading: canManage
                              ? Checkbox(
                                  value: _selected.contains(row.id),
                                  onChanged: (_) => _toggle(row.id),
                                )
                              : null,
                          title: Row(
                            children: [
                              StatusBadge(label: row.action.replaceAll('_', ' ')),
                              const SizedBox(width: AppSpacing.xs),
                              Expanded(child: Text(trackResourceLabel(row.resourceType))),
                            ],
                          ),
                          subtitle: Text(
                            [
                              row.createdAt.toLocal().toString().substring(0, 16),
                              if (row.actorName != null)
                                row.actorName!
                              else if (row.actorType == 'system')
                                'System',
                              if (row.summary != null) row.summary!,
                            ].join(' · '),
                          ),
                          onTap: canManage ? () => _toggle(row.id) : null,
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
