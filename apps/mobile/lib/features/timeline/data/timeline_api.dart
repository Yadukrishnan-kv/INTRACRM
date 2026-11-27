import '../../../core/error/result.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_envelope.dart';
import '../domain/timeline_models.dart';

class TimelineApi {
  TimelineApi(this._client);

  final ApiClient _client;

  Future<Result<ApiSuccess<List<TimelineEvent>>>> list({
    String? cursor,
    String? leadId,
    String? eventCode,
    String? membershipId,
    DateTime? from,
    DateTime? to,
  }) {
    return _client.get(
      leadId == null ? '/timeline' : '/leads/$leadId/timeline',
      query: {
        'limit': 20,
        'cursor': ?cursor,
        'eventCode': ?eventCode,
        'membershipId': ?membershipId,
        'from': ?from?.toUtc().toIso8601String(),
        'to': ?to?.toUtc().toIso8601String(),
      },
      parse: (json) {
        final items = json as List<dynamic>? ?? const [];
        return [
          for (final item in items)
            if (item is Map<String, dynamic>) TimelineEvent.fromJson(item),
        ];
      },
    );
  }

  /// `GET /timeline/summary` — activity counts grouped by event code, for a
  /// daily activity review (mirrors apps/web TimelinePage's employee+day filters).
  Future<Result<ApiSuccess<List<TimelineSummaryItem>>>> summary({
    String? membershipId,
    DateTime? from,
    DateTime? to,
  }) {
    return _client.get(
      '/timeline/summary',
      query: {
        'membershipId': ?membershipId,
        'from': ?from?.toUtc().toIso8601String(),
        'to': ?to?.toUtc().toIso8601String(),
      },
      parse: (json) {
        final items = json as List<dynamic>? ?? const [];
        return [
          for (final item in items)
            if (item is Map<String, dynamic>) TimelineSummaryItem.fromJson(item),
        ];
      },
    );
  }

  Future<Result<ApiSuccess<Map<String, dynamic>>>> addSiteVisit({
    required String leadId,
    required DateTime scheduledAt,
    String? purpose,
    String? city,
    String? notes,
  }) {
    return _client.post(
      '/leads/$leadId/site-visits',
      data: {
        'scheduledAt': scheduledAt.toUtc().toIso8601String(),
        if (purpose != null && purpose.isNotEmpty) 'purpose': purpose,
        if (city != null && city.isNotEmpty) 'city': city,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      },
      parse: (json) => json! as Map<String, dynamic>,
    );
  }

  /// `POST /leads/:leadId/quotations` — requires BOTH `quotation:create` and
  /// `quotation:send`; gate any caller on `canCreateQuotation && canSendQuotation`.
  Future<Result<ApiSuccess<Map<String, dynamic>>>> sendQuotation({
    required String leadId,
    required int totalMinor,
    String? notes,
  }) {
    return _client.post(
      '/leads/$leadId/quotations',
      data: {
        'totalMinor': totalMinor,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      },
      parse: (json) => json! as Map<String, dynamic>,
    );
  }
}
