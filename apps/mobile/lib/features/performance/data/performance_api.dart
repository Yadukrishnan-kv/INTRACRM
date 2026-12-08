import '../../../core/error/result.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_envelope.dart';
import '../../reports/domain/report_date_range.dart';
import '../domain/performance.dart';

class PerformanceApi {
  PerformanceApi(this._client);

  final ApiClient _client;

  Future<Result<ApiSuccess<PerformanceCatalog>>> catalog() {
    return _client.get(
      '/performance/catalog',
      parse: (json) => PerformanceCatalog.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<PerformanceBoard>>> leaderboard({
    String periodType = 'monthly',
    String? teamId,
    String basis = 'sales',
  }) {
    return _client.get(
      '/performance/leaderboard',
      query: {
        'periodType': periodType,
        'teamId': ?teamId,
        'basis': basis,
        'limit': 100,
      },
      parse: (json) => PerformanceBoard.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<PerformanceCard>>> me({String periodType = 'monthly'}) {
    return _client.get(
      '/performance/me',
      query: {'periodType': periodType},
      parse: (json) => PerformanceCard.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<PerformanceCard>>> getById(
    String membershipId, {
    String periodType = 'monthly',
  }) {
    return _client.get(
      '/performance/$membershipId',
      query: {'periodType': periodType},
      parse: (json) => PerformanceCard.fromJson(json! as Map<String, dynamic>),
    );
  }

  /// With a [range] (inclusive YYYY-MM-DD) the API reports that custom period
  /// and ignores [periodType].
  Future<Result<ApiSuccess<PerformanceReport>>> report({
    String periodType = 'monthly',
    ReportDateRange? range,
  }) {
    return _client.get(
      '/reports/performance',
      query: range == null ? {'periodType': periodType} : range.toQuery(ReportDateMode.ymd),
      parse: (json) => PerformanceReport.fromJson(json! as Map<String, dynamic>),
    );
  }
}
