import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/di/providers.dart';
import '../../../core/error/result.dart';
import '../../../core/network/api_envelope.dart';
import '../../reports/domain/report_date_range.dart';
import '../../staff/application/staff_providers.dart';
import '../../staff/domain/staff_models.dart';
import '../data/tracks_api.dart';
import '../domain/track_catalog.dart';
import '../domain/track_row.dart';
import '../presentation/track_report_page.dart' show tracksApiProvider;

final activityApiProvider = Provider<ActivityApi>((ref) {
  return ActivityApi(ref.watch(apiClientProvider));
});

/// Active staff for the Activity Log's actor filter; small and changes rarely,
/// so kept alive for the session (same convention as follow-ups' owner list).
final activityStaffOptionsProvider = FutureProvider<List<StaffMember>>((ref) async {
  final result = await ref.read(staffApiProvider).listStaff(status: 'active');
  return switch (result) {
    Success(:final value) => value.data,
    Err() => const <StaffMember>[],
  };
});

final activityCatalogProvider = FutureProvider<TrackCatalog>((ref) async {
  final result = await ref.read(tracksApiProvider).catalog();
  return switch (result) {
    Success(:final value) => value.data,
    Err() => const TrackCatalog(),
  };
});

class ActivityLogFilter {
  const ActivityLogFilter({this.action, this.resourceType, this.actorId, this.range});

  final String? action;
  final String? resourceType;
  final String? actorId;
  final ReportDateRange? range;

  ActivityLogFilter copyWith({
    Object? action = _unset,
    Object? resourceType = _unset,
    Object? actorId = _unset,
    Object? range = _unset,
  }) {
    return ActivityLogFilter(
      action: action == _unset ? this.action : action as String?,
      resourceType: resourceType == _unset ? this.resourceType : resourceType as String?,
      actorId: actorId == _unset ? this.actorId : actorId as String?,
      range: range == _unset ? this.range : range as ReportDateRange?,
    );
  }

  static const _unset = Object();
}

class ActivityLogPage {
  const ActivityLogPage({required this.items, required this.page});

  final List<TrackRow> items;
  final PageMeta page;
}

final activityLogProvider =
    AsyncNotifierProvider<ActivityLogController, Result<ActivityLogPage>>(
      ActivityLogController.new,
    );

class ActivityLogController extends AsyncNotifier<Result<ActivityLogPage>> {
  ActivityLogFilter _filter = const ActivityLogFilter();
  var _loadingMore = false;

  ActivityLogFilter get filter => _filter;

  @override
  Future<Result<ActivityLogPage>> build() {
    return _load();
  }

  Future<void> apply(ActivityLogFilter filter) async {
    _filter = filter;
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<void> loadMore() async {
    final current = state.value;
    if (_loadingMore || current is! Success<ActivityLogPage>) {
      return;
    }
    final cursor = current.value.page.nextCursor;
    if (!current.value.page.hasMore || cursor == null) {
      return;
    }
    _loadingMore = true;
    final next = await _load(cursor: cursor);
    _loadingMore = false;
    if (next is Success<ActivityLogPage>) {
      state = AsyncData(
        Success(
          ActivityLogPage(
            items: [...current.value.items, ...next.value.items],
            page: next.value.page,
          ),
        ),
      );
    }
  }

  /// Removes [ids] from the currently-loaded page immediately (optimistic),
  /// then refreshes from the server to pick up the true page boundaries.
  Future<void> removeLocally(Set<String> ids) async {
    final current = state.value;
    if (current is! Success<ActivityLogPage>) {
      return;
    }
    state = AsyncData(
      Success(
        ActivityLogPage(
          items: [for (final row in current.value.items) if (!ids.contains(row.id)) row],
          page: current.value.page,
        ),
      ),
    );
  }

  Future<Result<ActivityLogPage>> _load({String? cursor}) async {
    final dateQuery = reportRangeQuery(_filter.range, ReportDateMode.instant);
    final result = await ref.read(tracksApiProvider).list(
      cursor: cursor,
      action: _filter.action,
      resourceType: _filter.resourceType,
      actorId: _filter.actorId,
      from: dateQuery['from'],
      to: dateQuery['to'],
    );
    return switch (result) {
      Success(:final value) => Success(
        ActivityLogPage(
          items: value.data,
          page: value.meta.page ?? const PageMeta(limit: 30, hasMore: false),
        ),
      ),
      Err(:final failure) => Err(failure),
    };
  }
}
