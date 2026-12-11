import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/di/providers.dart';
import '../../../core/error/result.dart';
import '../../../core/network/api_envelope.dart';
import '../data/account_api.dart';
import '../domain/account.dart';

final accountApiProvider = Provider<AccountApi>((ref) {
  return AccountApi(ref.watch(apiClientProvider));
});

class AccountPage {
  const AccountPage({required this.items, required this.page});

  final List<AccountInvoice> items;
  final PageMeta page;
}

final accountListProvider = AsyncNotifierProvider<AccountListController, Result<AccountPage>>(
  AccountListController.new,
);

class AccountListController extends AsyncNotifier<Result<AccountPage>> {
  String? _paymentStatus;
  String? _q;
  var _loadingMore = false;

  String? get paymentStatus => _paymentStatus;
  String? get q => _q;

  @override
  Future<Result<AccountPage>> build() {
    return _load();
  }

  Future<void> setPaymentStatus(String? value) async {
    _paymentStatus = value;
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

  Future<void> loadMore() async {
    final current = state.value;
    if (_loadingMore || current is! Success<AccountPage>) {
      return;
    }
    final cursor = current.value.page.nextCursor;
    if (!current.value.page.hasMore || cursor == null) {
      return;
    }
    _loadingMore = true;
    final next = await _load(cursor: cursor);
    _loadingMore = false;
    if (next is Success<AccountPage>) {
      state = AsyncData(
        Success(
          AccountPage(
            items: [...current.value.items, ...next.value.items],
            page: next.value.page,
          ),
        ),
      );
    }
  }

  Future<Result<AccountPage>> _load({String? cursor}) async {
    final result = await ref.read(accountApiProvider).list(
      cursor: cursor,
      paymentStatus: _paymentStatus,
      q: _q,
    );
    return switch (result) {
      Success(:final value) => Success(
        AccountPage(
          items: value.data,
          page: value.meta.page ?? const PageMeta(limit: 20, hasMore: false),
        ),
      ),
      Err(:final failure) => Err(failure),
    };
  }
}

class PaymentHistoryPage {
  const PaymentHistoryPage({required this.items, required this.page});

  final List<AccountPaymentRow> items;
  final PageMeta page;
}

final paymentHistoryProvider =
    AsyncNotifierProvider<PaymentHistoryController, Result<PaymentHistoryPage>>(
      PaymentHistoryController.new,
    );

class PaymentHistoryController extends AsyncNotifier<Result<PaymentHistoryPage>> {
  String? _q;
  String? _method;
  var _loadingMore = false;

  String? get q => _q;
  String? get method => _method;

  @override
  Future<Result<PaymentHistoryPage>> build() {
    return _load();
  }

  Future<void> setQuery(String? value) async {
    _q = value?.trim().isEmpty == true ? null : value?.trim();
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<void> setMethod(String? value) async {
    _method = value;
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    state = AsyncData(await _load());
  }

  Future<void> loadMore() async {
    final current = state.value;
    if (_loadingMore || current is! Success<PaymentHistoryPage>) {
      return;
    }
    final cursor = current.value.page.nextCursor;
    if (!current.value.page.hasMore || cursor == null) {
      return;
    }
    _loadingMore = true;
    final next = await _load(cursor: cursor);
    _loadingMore = false;
    if (next is Success<PaymentHistoryPage>) {
      state = AsyncData(
        Success(
          PaymentHistoryPage(
            items: [...current.value.items, ...next.value.items],
            page: next.value.page,
          ),
        ),
      );
    }
  }

  Future<Result<PaymentHistoryPage>> _load({String? cursor}) async {
    final result = await ref.read(accountApiProvider).payments(
      cursor: cursor,
      q: _q,
      method: _method,
    );
    return switch (result) {
      Success(:final value) => Success(
        PaymentHistoryPage(
          items: value.data,
          page: value.meta.page ?? const PageMeta(limit: 20, hasMore: false),
        ),
      ),
      Err(:final failure) => Err(failure),
    };
  }
}
