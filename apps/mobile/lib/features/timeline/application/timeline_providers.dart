import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/di/providers.dart';
import '../../../core/error/result.dart';
import '../../../core/network/api_envelope.dart';
import '../data/timeline_api.dart';
import '../domain/timeline_models.dart';

final timelineApiProvider = Provider<TimelineApi>((ref) {
  return TimelineApi(ref.watch(apiClientProvider));
});

class TimelinePage {
  const TimelinePage({required this.items, required this.page});

  final List<TimelineEvent> items;
  final PageMeta page;
}

/// Daily-activity-log filters (mirrors apps/web TimelinePage's employee + day
/// query params). Kept as standalone providers so the summary chips can watch
/// them independently of the paged feed.
final timelineEventFilterProvider = StateProvider<String?>((ref) => null);
final timelineEmployeeFilterProvider = StateProvider<String?>((ref) => null);
final timelineDayFilterProvider = StateProvider<DateTime?>((ref) => null);

/// Activity counts grouped by event code for the selected employee/day — only
/// fetched once an employee is picked (mirrors timelineApi.summary on web).
final timelineSummaryProvider = FutureProvider<List<TimelineSummaryItem>>((ref) async {
  final membershipId = ref.watch(timelineEmployeeFilterProvider);
  if (membershipId == null) {
    return const [];
  }
  final day = ref.watch(timelineDayFilterProvider);
  final result = await ref.read(timelineApiProvider).summary(
    membershipId: membershipId,
    from: day,
    to: day?.add(const Duration(days: 1)),
  );
  return switch (result) {
    Success(:final value) => value.data,
    Err() => const [],
  };
});

final timelineFeedProvider =
    AsyncNotifierProvider<TimelineFeedController, Result<TimelinePage>>(
      TimelineFeedController.new,
    );

class TimelineFeedController extends AsyncNotifier<Result<TimelinePage>> {
  var _loadingMore = false;

  @override
  Future<Result<TimelinePage>> build() {
    // Rebuild the feed whenever any daily-activity-log filter changes.
    ref.watch(timelineEventFilterProvider);
    ref.watch(timelineEmployeeFilterProvider);
    ref.watch(timelineDayFilterProvider);
    return _load();
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<void> loadMore() async {
    final current = state.value;
    if (_loadingMore || current is! Success<TimelinePage>) {
      return;
    }
    final cursor = current.value.page.nextCursor;
    if (!current.value.page.hasMore || cursor == null) {
      return;
    }
    _loadingMore = true;
    final next = await _load(cursor: cursor);
    _loadingMore = false;
    if (next is Success<TimelinePage>) {
      state = AsyncData(
        Success(
          TimelinePage(
            items: [...current.value.items, ...next.value.items],
            page: next.value.page,
          ),
        ),
      );
    }
  }

  Future<Result<TimelinePage>> _load({String? cursor}) async {
    final day = ref.read(timelineDayFilterProvider);
    final result = await ref.read(timelineApiProvider).list(
      cursor: cursor,
      eventCode: ref.read(timelineEventFilterProvider),
      membershipId: ref.read(timelineEmployeeFilterProvider),
      from: day,
      to: day?.add(const Duration(days: 1)),
    );
    return switch (result) {
      Success(:final value) => Success(
        TimelinePage(
          items: value.data,
          page: value.meta.page ?? const PageMeta(limit: 20, hasMore: false),
        ),
      ),
      Err(:final failure) => Err(failure),
    };
  }
}
