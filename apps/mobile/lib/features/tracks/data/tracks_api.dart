import '../../../core/error/result.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_envelope.dart';
import '../../reports/domain/report_date_range.dart';
import '../domain/track_catalog.dart';
import '../domain/track_report.dart';
import '../domain/track_row.dart';

class TracksApi {
  TracksApi(this._client);

  final ApiClient _client;

  Future<Result<ApiSuccess<TrackReport>>> report({ReportDateRange? range}) {
    return _client.get(
      '/reports/tracks',
      query: reportRangeQuery(range, ReportDateMode.instant),
      parse: (json) => TrackReport.fromJson(json! as Map<String, dynamic>),
    );
  }

  /// Audit trail for one lead (`audit:read`), cursor-paginated.
  Future<Result<ApiSuccess<List<TrackRow>>>> leadTracks(
    String leadId, {
    String? cursor,
  }) {
    return _client.get(
      '/leads/$leadId/tracks',
      query: {'cursor': ?cursor, 'limit': 50},
      parse: (json) => [
        for (final item in json as List<dynamic>? ?? const [])
          if (item is Map<String, dynamic>) TrackRow.fromJson(item),
      ],
    );
  }

  /// The Activity Log: every login/logout/page-view/create/update/delete
  /// across the tenant (`audit:read`), cursor-paginated.
  Future<Result<ApiSuccess<List<TrackRow>>>> list({
    String? cursor,
    String? action,
    String? resourceType,
    String? actorId,
    String? from,
    String? to,
    int limit = 30,
  }) {
    return _client.get(
      '/tracks',
      query: {
        'limit': limit,
        'cursor': ?cursor,
        'action': ?action,
        'resourceType': ?resourceType,
        'actorId': ?actorId,
        'from': ?from,
        'to': ?to,
      },
      parse: (json) => [
        for (final item in json as List<dynamic>? ?? const [])
          if (item is Map<String, dynamic>) TrackRow.fromJson(item),
      ],
    );
  }

  Future<Result<ApiSuccess<TrackCatalog>>> catalog() {
    return _client.get(
      '/tracks/catalog',
      parse: (json) => TrackCatalog.fromJson(json! as Map<String, dynamic>),
    );
  }

  /// Bulk-delete selected Activity Log entries (`audit:manage`); tenant-scoped
  /// server-side, so an id belonging to another tenant can never be hit.
  Future<Result<ApiSuccess<Map<String, dynamic>>>> bulkDelete(List<String> ids) {
    return _client.delete(
      '/tracks',
      data: {'ids': ids},
      parse: (json) => json! as Map<String, dynamic>,
    );
  }
}

class ActivityApi {
  ActivityApi(this._client);

  final ApiClient _client;

  /// Fire-and-forget: feeds the Activity Log's page-view trail. Callers
  /// should swallow errors — this must never affect navigation.
  Future<Result<ApiSuccess<void>>> pageView(String path, {String? label}) {
    return _client.post(
      '/activity/page-view',
      data: {'path': path, 'label': ?label},
      parse: (_) {},
    );
  }
}
