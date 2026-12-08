import '../../../core/error/result.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_envelope.dart';
import '../domain/account.dart';

class AccountApi {
  AccountApi(this._client);

  final ApiClient _client;

  Future<Result<ApiSuccess<List<AccountInvoice>>>> list({
    String? cursor,
    String? paymentStatus,
  }) {
    return _client.get(
      '/billing/invoices',
      query: {
        'limit': 20,
        'cursor': ?cursor,
        'paymentStatus': ?paymentStatus,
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

  Future<Result<List<int>>> receiptPdf(String paymentId) =>
      _client.getBytes('/billing/payments/$paymentId/receipt-pdf');
}
