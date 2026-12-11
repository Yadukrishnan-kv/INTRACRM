import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/di/providers.dart';
import '../../../core/error/result.dart';
import '../data/orders_api.dart';
import '../domain/order.dart';

final ordersApiProvider = Provider<OrdersApi>((ref) {
  return OrdersApi(ref.watch(apiClientProvider));
});

final orderListProvider = AsyncNotifierProvider<OrderListController, Result<List<OrderRow>>>(
  OrderListController.new,
);

class OrderListController extends AsyncNotifier<Result<List<OrderRow>>> {
  String? _deliveryState;
  String? _q;

  String? get deliveryState => _deliveryState;
  String? get q => _q;

  @override
  Future<Result<List<OrderRow>>> build() {
    return _load();
  }

  Future<void> setDeliveryState(String? value) async {
    _deliveryState = value;
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<void> setQuery(String? value) async {
    _q = value?.trim().isEmpty == true ? null : value?.trim();
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<Result<List<OrderRow>>> _load() async {
    final result = await ref.read(ordersApiProvider).list(state: _deliveryState, q: _q);
    return switch (result) {
      Success(:final value) => Success(value.data),
      Err(:final failure) => Err(failure),
    };
  }
}
