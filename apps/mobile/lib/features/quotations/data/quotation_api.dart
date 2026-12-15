import '../../../core/error/result.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_envelope.dart';
import '../../reports/domain/report_date_range.dart';
import '../domain/quotation.dart';
import '../domain/sales_report.dart';

class QuotationApi {
  QuotationApi(this._client);

  final ApiClient _client;

  Future<Result<ApiSuccess<QuotationCatalog>>> catalog() {
    return _client.get(
      '/quotations/catalog',
      parse: (json) => QuotationCatalog.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<List<Quotation>>>> list({
    String? cursor,
    String? status,
    String? leadId,
    bool? pending,
    String? bucket,
  }) {
    return _client.get(
      '/quotations',
      query: {
        'limit': 20,
        'cursor': ?cursor,
        'status': ?status,
        'leadId': ?leadId,
        if (pending == true) 'pending': true,
        'bucket': ?bucket,
      },
      parse: (json) {
        final items = json as List<dynamic>? ?? const [];
        return [
          for (final item in items)
            if (item is Map<String, dynamic>) Quotation.fromJson(item),
        ];
      },
    );
  }

  Future<Result<ApiSuccess<Quotation>>> getById(String id) {
    return _client.get(
      '/quotations/$id',
      parse: (json) => Quotation.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<Quotation>>> create({
    required String leadId,
    required List<Map<String, dynamic>> items,
    String? title,
    String? notes,
    String? terms,
    String? validUntilOn,
    String? expectedCloseOn,
    List<Map<String, dynamic>>? charges,
    List<Map<String, String>>? specs,
    int? discountMinor,
    bool? gstInclusive,
    String? assignedToMembershipId,
  }) {
    return _client.post(
      '/quotations',
      data: {
        'charges': ?charges,
        'specs': ?specs,
        'discountMinor': ?discountMinor,
        'gstInclusive': ?gstInclusive,
        'leadId': leadId,
        'items': items,
        if (title != null && title.isNotEmpty) 'title': title,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
        if (terms != null && terms.isNotEmpty) 'terms': terms,
        'validUntilOn': ?validUntilOn,
        'expectedCloseOn': ?expectedCloseOn,
        'assignedToMembershipId': ?assignedToMembershipId,
      },
      parse: (json) => Quotation.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<Quotation>>> update({
    required String id,
    required int version,
    required List<Map<String, dynamic>> items,
    String? title,
    String? notes,
    String? terms,
    String? validUntilOn,
    String? expectedCloseOn,
    List<Map<String, dynamic>>? charges,
    List<Map<String, String>>? specs,
    int? discountMinor,
    bool? gstInclusive,
    String? assignedToMembershipId,
  }) {
    return _client.patch(
      '/quotations/$id',
      data: {
        'charges': ?charges,
        'specs': ?specs,
        'discountMinor': ?discountMinor,
        'gstInclusive': ?gstInclusive,
        'version': version,
        'items': items,
        'title': ?title,
        'notes': ?notes,
        'terms': ?terms,
        'validUntilOn': ?validUntilOn,
        'expectedCloseOn': ?expectedCloseOn,
        'assignedToMembershipId': ?assignedToMembershipId,
      },
      parse: (json) => Quotation.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<List<int>>> pdf(String id, {bool? hideDpMargin, bool? hideProfit}) => _client.getBytes(
        '/quotations/$id/pdf',
        query: _pdfQuery(hideDpMargin: hideDpMargin, hideProfit: hideProfit),
      );

  Future<Result<List<int>>> invoicePdf(String id, {bool? hideDpMargin, bool? hideProfit}) => _client.getBytes(
        '/quotations/$id/invoice-pdf',
        query: _pdfQuery(hideDpMargin: hideDpMargin, hideProfit: hideProfit),
      );

  Map<String, dynamic>? _pdfQuery({bool? hideDpMargin, bool? hideProfit}) {
    if (hideDpMargin != true && hideProfit != true) return null;
    return {
      if (hideDpMargin == true) 'hideDpMargin': 'true',
      if (hideProfit == true) 'hideProfit': 'true',
    };
  }

  Future<Result<ApiSuccess<bool>>> remove(String id) {
    return _client.delete(
      '/quotations/$id',
      parse: (_) => true,
    );
  }

  Future<Result<ApiSuccess<Quotation>>> send({
    required String id,
    required int version,
  }) {
    return _client.post(
      '/quotations/$id/send',
      data: {'version': version},
      parse: (json) => Quotation.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<Quotation>>> changeStatus({
    required String id,
    required String status,
    required int version,
    String? reason,
  }) {
    return _client.post(
      '/quotations/$id/status',
      data: {
        'status': status,
        'version': version,
        if (reason != null && reason.isNotEmpty) 'reason': reason,
      },
      parse: (json) => Quotation.fromJson(json! as Map<String, dynamic>),
    );
  }

  /// Undoes an accidental/incorrect Won — Admin/Manager-only
  /// (`quotation:manage_won`). Moves the quotation back to Approved and removes
  /// the invoice/order auto-created on winning; refused if a payment has
  /// already been recorded against that invoice.
  Future<Result<ApiSuccess<Quotation>>> revertWon({
    required String id,
    int? version,
    String? reason,
  }) {
    return _client.post(
      '/quotations/$id/revert-won',
      data: {
        'version': ?version,
        if (reason != null && reason.isNotEmpty) 'reason': reason,
      },
      parse: (json) => Quotation.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<Quotation>>> scheduleFollowUp({
    required String id,
    required int version,
    DateTime? nextFollowUpAt,
    DateTime? remindAt,
    String? expectedCloseOn,
    String? note,
    bool logged = false,
  }) {
    return _client.post(
      '/quotations/$id/follow-up',
      data: {
        'version': version,
        if (nextFollowUpAt != null) 'nextFollowUpAt': nextFollowUpAt.toUtc().toIso8601String(),
        if (remindAt != null) 'remindAt': remindAt.toUtc().toIso8601String(),
        'expectedCloseOn': ?expectedCloseOn,
        if (note != null && note.isNotEmpty) 'note': note,
        if (logged) 'logged': true,
      },
      parse: (json) => Quotation.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<QuotationSummary>>> summary() {
    return _client.get(
      '/quotations/summary',
      parse: (json) => QuotationSummary.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<QuotationFollowUpDashboard>>> dashboard() {
    return _client.get(
      '/quotations/engine/dashboard',
      parse: (json) => QuotationFollowUpDashboard.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<QuotationReport>>> report({ReportDateRange? range}) {
    return _client.get(
      '/reports/quotations',
      query: reportRangeQuery(range, ReportDateMode.instant),
      parse: (json) => QuotationReport.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<SalesReport>>> salesReport({ReportDateRange? range}) {
    return _client.get(
      '/reports/sales',
      query: reportRangeQuery(range, ReportDateMode.instant),
      parse: (json) => SalesReport.fromJson(json! as Map<String, dynamic>),
    );
  }
}
