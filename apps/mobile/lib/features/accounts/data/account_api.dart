import '../../../core/error/result.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_envelope.dart';
import '../../reports/domain/report_date_range.dart';
import '../domain/account.dart';
import '../domain/accounts_payment_report.dart';

class AccountApi {
  AccountApi(this._client);

  final ApiClient _client;

  Future<Result<ApiSuccess<List<AccountInvoice>>>> list({
    String? cursor,
    String? paymentStatus,
    String? q,
  }) {
    return _client.get(
      '/billing/invoices',
      query: {
        'limit': 20,
        'cursor': ?cursor,
        'paymentStatus': ?paymentStatus,
        'q': ?q,
      },
      parse: (json) {
        final items = json as List<dynamic>? ?? const [];
        return [
          for (final item in items)
            if (item is Map<String, dynamic>) AccountInvoice.fromJson(item),
        ];
      },
    );
  }

  /// Payment history: every payment recorded tenant-wide, newest first.
  Future<Result<ApiSuccess<List<AccountPaymentRow>>>> payments({
    String? cursor,
    String? q,
    String? method,
    String? from,
    String? to,
  }) {
    return _client.get(
      '/billing/payments',
      query: {
        'limit': 20,
        'cursor': ?cursor,
        'q': ?q,
        'method': ?method,
        'from': ?from,
        'to': ?to,
      },
      parse: (json) {
        final items = json as List<dynamic>? ?? const [];
        return [
          for (final item in items)
            if (item is Map<String, dynamic>) AccountPaymentRow.fromJson(item),
        ];
      },
    );
  }

  Future<Result<ApiSuccess<AccountDetail>>> detail(String invoiceId) {
    return _client.get(
      '/billing/invoices/$invoiceId',
      parse: (json) => AccountDetail.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<ApiSuccess<Map<String, dynamic>>>> recordPayment(
    String invoiceId, {
    required int amountMinor,
    required String paidOn,
    String? method,
    String? note,
  }) {
    return _client.post(
      '/billing/invoices/$invoiceId/payments',
      data: {
        'amountMinor': amountMinor,
        'paidOn': paidOn,
        'method': ?method,
        'note': ?note,
      },
      parse: (json) => json! as Map<String, dynamic>,
    );
  }

  Future<Result<ApiSuccess<Map<String, dynamic>>>> updatePayment(
    String paymentId, {
    required int amountMinor,
    required String paidOn,
    String? method,
    String? note,
    int? version,
  }) {
    return _client.patch(
      '/billing/payments/$paymentId',
      data: {
        'amountMinor': amountMinor,
        'paidOn': paidOn,
        'method': ?method,
        'note': ?note,
        'version': ?version,
      },
      parse: (json) => json! as Map<String, dynamic>,
    );
  }

  Future<Result<ApiSuccess<AccountsPaymentReport>>> paymentReport({ReportDateRange? range}) {
    return _client.get(
      '/reports/accounts-payments',
      query: reportRangeQuery(range, ReportDateMode.instant),
      parse: (json) => AccountsPaymentReport.fromJson(json! as Map<String, dynamic>),
    );
  }

  Future<Result<List<int>>> receiptPdf(String paymentId) =>
      _client.getBytes('/billing/payments/$paymentId/receipt-pdf');
}
