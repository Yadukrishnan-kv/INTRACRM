/// GET /reports/accounts-payments — aggregate payment stats, tenant-wide.
class AccountsPaymentReport {
  const AccountsPaymentReport({
    required this.generatedAt,
    required this.totals,
    this.byMethod = const [],
    this.byInvoiceStatus = const [],
    this.byAssignee = const [],
    this.byMonth = const [],
  });

  final DateTime generatedAt;
  final AccountsPaymentTotals totals;
  final List<AccountsPaymentMethodRow> byMethod;
  final List<AccountsPaymentStatusRow> byInvoiceStatus;
  final List<AccountsPaymentAssigneeRow> byAssignee;
  final List<AccountsPaymentMonthRow> byMonth;

  factory AccountsPaymentReport.fromJson(Map<String, dynamic> json) {
    return AccountsPaymentReport(
      generatedAt:
          DateTime.tryParse(json['generatedAt'] as String? ?? '') ?? DateTime.now().toUtc(),
      totals: AccountsPaymentTotals.fromJson(json['totals'] as Map<String, dynamic>? ?? const {}),
      byMethod: [
        for (final item in json['byMethod'] as List<dynamic>? ?? const [])
          if (item is Map<String, dynamic>) AccountsPaymentMethodRow.fromJson(item),
      ],
      byInvoiceStatus: [
        for (final item in json['byInvoiceStatus'] as List<dynamic>? ?? const [])
          if (item is Map<String, dynamic>) AccountsPaymentStatusRow.fromJson(item),
      ],
      byAssignee: [
        for (final item in json['byAssignee'] as List<dynamic>? ?? const [])
          if (item is Map<String, dynamic>) AccountsPaymentAssigneeRow.fromJson(item),
      ],
      byMonth: [
        for (final item in json['byMonth'] as List<dynamic>? ?? const [])
          if (item is Map<String, dynamic>) AccountsPaymentMonthRow.fromJson(item),
      ],
    );
  }
}

class AccountsPaymentTotals {
  const AccountsPaymentTotals({required this.count, required this.amountMinor, this.averageMinor});

  final int count;
  final int amountMinor;
  final int? averageMinor;

  factory AccountsPaymentTotals.fromJson(Map<String, dynamic> json) {
    return AccountsPaymentTotals(
      count: json['count'] as int? ?? 0,
      amountMinor: json['amountMinor'] as int? ?? 0,
      averageMinor: json['averageMinor'] as int?,
    );
  }
}

class AccountsPaymentMethodRow {
  const AccountsPaymentMethodRow({required this.method, required this.count, required this.amountMinor});

  final String method;
  final int count;
  final int amountMinor;

  factory AccountsPaymentMethodRow.fromJson(Map<String, dynamic> json) {
    return AccountsPaymentMethodRow(
      method: json['method'] as String? ?? 'other',
      count: json['count'] as int? ?? 0,
      amountMinor: json['amountMinor'] as int? ?? 0,
    );
  }
}

class AccountsPaymentStatusRow {
  const AccountsPaymentStatusRow({required this.status, required this.count, required this.amountMinor});

  final String status;
  final int count;
  final int amountMinor;

  factory AccountsPaymentStatusRow.fromJson(Map<String, dynamic> json) {
    return AccountsPaymentStatusRow(
      status: json['status'] as String? ?? 'unpaid',
      count: json['count'] as int? ?? 0,
      amountMinor: json['amountMinor'] as int? ?? 0,
    );
  }
}

class AccountsPaymentAssigneeRow {
  const AccountsPaymentAssigneeRow({
    this.membershipId,
    this.name,
    required this.count,
    required this.amountMinor,
  });

  final String? membershipId;
  final String? name;
  final int count;
  final int amountMinor;

  factory AccountsPaymentAssigneeRow.fromJson(Map<String, dynamic> json) {
    return AccountsPaymentAssigneeRow(
      membershipId: json['membershipId'] as String?,
      name: json['name'] as String?,
      count: json['count'] as int? ?? 0,
      amountMinor: json['amountMinor'] as int? ?? 0,
    );
  }
}

class AccountsPaymentMonthRow {
  const AccountsPaymentMonthRow({required this.month, required this.count, required this.amountMinor});

  final String month;
  final int count;
  final int amountMinor;

  factory AccountsPaymentMonthRow.fromJson(Map<String, dynamic> json) {
    return AccountsPaymentMonthRow(
      month: json['month'] as String? ?? '',
      count: json['count'] as int? ?? 0,
      amountMinor: json['amountMinor'] as int? ?? 0,
    );
  }
}
