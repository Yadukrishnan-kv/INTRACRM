import '../../../core/error/result.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_envelope.dart';
import '../domain/order.dart';

class OrdersApi {
  OrdersApi(this._client);

  final ApiClient _client;

  Future<Result<ApiSuccess<List<OrderRow>>>> list({
    String? state,
    String? assignedToMembershipId,
    String? q,
  }) {
    return _client.get(
      '/orders',
      query: {
        'state': ?state,
        'assignedToMembershipId': ?assignedToMembershipId,
        'q': ?q,
      },
      parse: (json) {
        final items = json as List<dynamic>? ?? const [];
        return [
          for (final item in items)
            if (item is Map<String, dynamic>) OrderRow.fromJson(item),
        ];
      },
    );
  }

  Future<Result<ApiSuccess<OrderRow>>> get(String orderId) {
    return _client.get(
      '/orders/$orderId',
      parse: (json) => OrderRow.fromJson(json! as Map<String, dynamic>),
    );
  }

  /// Date fields are always sent explicitly — `null` clears the field,
  /// omitting a param entirely is not supported here since every edit touches
  /// all four date fields on the form.
  Future<Result<ApiSuccess<OrderRow>>> update(
    String orderId, {
    required String orderConfirmedOn,
    required String? advancePaymentReceivedOn,
    required String? expectedDeliveryOn,
    required String? actualDeliveryOn,
    String? notes,
    int? version,
  }) {
    return _client.patch(
      '/orders/$orderId',
      data: {
        'orderConfirmedOn': orderConfirmedOn,
        'advancePaymentReceivedOn': advancePaymentReceivedOn,
        'expectedDeliveryOn': expectedDeliveryOn,
        'actualDeliveryOn': actualDeliveryOn,
        'notes': ?notes,
        'version': ?version,
      },
      parse: (json) => OrderRow.fromJson(json! as Map<String, dynamic>),
    );
  }
}
