/// One row in the Accounts list — a won quotation that has an invoice.
class AccountInvoice {
  const AccountInvoice({
    required this.id,
    required this.invoiceNumber,
    required this.status,
    required this.paymentStatus,
    required this.currency,
    required this.totalMinor,
    required this.balanceMinor,
    this.quotationId,
    this.quotationNumber,
    this.customerName,
    this.assigneeName,
    this.wonAt,
    this.issuedOn,
  });

  final String id;
  final String? quotationId;
  final String? quotationNumber;
  final String? customerName;
  final String? assigneeName;
  final String invoiceNumber;
  final String status;
  final String paymentStatus;
  final String currency;
  final int totalMinor;
  final int balanceMinor;
  final String? wonAt;
  final String? issuedOn;

  factory AccountInvoice.fromJson(Map<String, dynamic> json) {
    return AccountInvoice(
      id: json['id'] as String? ?? '',
      quotationId: json['quotationId'] as String?,
      quotationNumber: json['quotationNumber'] as String?,
      customerName: json['customerName'] as String?,
      assigneeName: json['assigneeName'] as String?,
      invoiceNumber: json['invoiceNumber'] as String? ?? '',
      status: json['status'] as String? ?? 'issued',
      paymentStatus: json['paymentStatus'] as String? ?? 'unpaid',
      currency: json['currency'] as String? ?? 'INR',
      totalMinor: json['totalMinor'] as int? ?? 0,
      balanceMinor: json['balanceMinor'] as int? ?? 0,
      wonAt: json['wonAt'] as String?,
      issuedOn: json['issuedOn'] as String?,
    );
  }
}

class AccountPayment {
  const AccountPayment({
    required this.id,
    required this.invoiceId,
    required this.version,
    required this.provider,
    required this.externalId,
    required this.amountMinor,
    required this.currency,
    required this.paidOn,
    required this.receivedAt,
    this.method,
    this.status,
    this.note,
  });

  final String id;
  final String invoiceId;
  final int version;
  final String provider;
  final String externalId;
  final int amountMinor;
  final String currency;
  final String? method;
  final String? status;
  final String? note;
  final String paidOn;
  final String receivedAt;

  factory AccountPayment.fromJson(Map<String, dynamic> json) {
    return AccountPayment(
      id: json['id'] as String? ?? '',
      invoiceId: json['invoiceId'] as String? ?? '',
      version: json['version'] as int? ?? 1,
      provider: json['provider'] as String? ?? '',
      externalId: json['externalId'] as String? ?? '',
      amountMinor: json['amountMinor'] as int? ?? 0,
      currency: json['currency'] as String? ?? 'INR',
      method: json['method'] as String?,
      status: json['status'] as String?,
      note: json['note'] as String?,
      paidOn: json['paidOn'] as String? ?? '',
      receivedAt: json['receivedAt'] as String? ?? '',
    );
  }
}

/// The invoice as shown on the Account detail page (a superset of the list row).
class AccountInvoiceView {
  const AccountInvoiceView({
    required this.id,
    required this.leadId,
    required this.provider,
    required this.externalId,
    required this.invoiceNumber,
    required this.status,
    required this.paymentStatus,
    required this.currency,
    required this.totalMinor,
    required this.balanceMinor,
    required this.syncStatus,
    this.quotationId,
    this.issuedOn,
    this.dueOn,
    this.paidAt,
    this.lastSyncedAt,
    this.warning,
  });

  final String id;
  final String leadId;
  final String? quotationId;
  final String provider;
  final String externalId;
  final String invoiceNumber;
  final String status;
  final String paymentStatus;
  final String currency;
  final int totalMinor;
  final int balanceMinor;
  final String? issuedOn;
  final String? dueOn;
  final String? paidAt;
  final String syncStatus;
  final String? lastSyncedAt;
  final String? warning;

  factory AccountInvoiceView.fromJson(Map<String, dynamic> json) {
    return AccountInvoiceView(
      id: json['id'] as String? ?? '',
      leadId: json['leadId'] as String? ?? '',
      quotationId: json['quotationId'] as String?,
      provider: json['provider'] as String? ?? '',
      externalId: json['externalId'] as String? ?? '',
      invoiceNumber: json['invoiceNumber'] as String? ?? '',
      status: json['status'] as String? ?? 'issued',
      paymentStatus: json['paymentStatus'] as String? ?? 'unpaid',
      currency: json['currency'] as String? ?? 'INR',
      totalMinor: json['totalMinor'] as int? ?? 0,
      balanceMinor: json['balanceMinor'] as int? ?? 0,
      issuedOn: json['issuedOn'] as String?,
      dueOn: json['dueOn'] as String?,
      paidAt: json['paidAt'] as String?,
      syncStatus: json['syncStatus'] as String? ?? 'pending',
      lastSyncedAt: json['lastSyncedAt'] as String?,
      warning: json['warning'] as String?,
    );
  }
}

class AccountQuotationSummary {
  const AccountQuotationSummary({
    required this.quotationNumber,
    this.customerName,
    this.assigneeName,
    this.wonAt,
  });

  final String quotationNumber;
  final String? customerName;
  final String? assigneeName;
  final String? wonAt;

  factory AccountQuotationSummary.fromJson(Map<String, dynamic> json) {
    return AccountQuotationSummary(
      quotationNumber: json['quotationNumber'] as String? ?? '',
      customerName: json['customerName'] as String?,
      assigneeName: json['assigneeName'] as String?,
      wonAt: json['wonAt'] as String?,
    );
  }
}

class AccountDetail {
  const AccountDetail({required this.invoice, required this.payments, this.quotation});

  final AccountInvoiceView invoice;
  final AccountQuotationSummary? quotation;
  final List<AccountPayment> payments;

  factory AccountDetail.fromJson(Map<String, dynamic> json) {
    final quotation = json['quotation'];
    final payments = json['payments'] as List<dynamic>? ?? const [];
    return AccountDetail(
      invoice: AccountInvoiceView.fromJson(json['invoice'] as Map<String, dynamic>? ?? const {}),
      quotation: quotation is Map<String, dynamic> ? AccountQuotationSummary.fromJson(quotation) : null,
      payments: [
        for (final item in payments)
          if (item is Map<String, dynamic>) AccountPayment.fromJson(item),
      ],
    );
  }
}

/// One row in the global Payment History list — a payment plus the invoice
/// context it belongs to (tenant-wide, not scoped to a single invoice).
class AccountPaymentRow {
  const AccountPaymentRow({
    required this.id,
    required this.invoiceId,
    required this.invoiceNumber,
    required this.invoicePaymentStatus,
    required this.externalId,
    required this.amountMinor,
    required this.currency,
    required this.paidOn,
    required this.receivedAt,
    this.quotationNumber,
    this.customerName,
    this.assigneeName,
    this.method,
    this.status,
    this.note,
  });

  final String id;
  final String invoiceId;
  final String invoiceNumber;
  final String? quotationNumber;
  final String? customerName;
  final String? assigneeName;
  final String invoicePaymentStatus;
  final String externalId;
  final int amountMinor;
  final String currency;
  final String? method;
  final String? status;
  final String? note;
  final String paidOn;
  final String receivedAt;

  factory AccountPaymentRow.fromJson(Map<String, dynamic> json) {
    return AccountPaymentRow(
      id: json['id'] as String? ?? '',
      invoiceId: json['invoiceId'] as String? ?? '',
      invoiceNumber: json['invoiceNumber'] as String? ?? '',
      quotationNumber: json['quotationNumber'] as String?,
      customerName: json['customerName'] as String?,
      assigneeName: json['assigneeName'] as String?,
      invoicePaymentStatus: json['invoicePaymentStatus'] as String? ?? 'unpaid',
      externalId: json['externalId'] as String? ?? '',
      amountMinor: json['amountMinor'] as int? ?? 0,
      currency: json['currency'] as String? ?? 'INR',
      method: json['method'] as String?,
      status: json['status'] as String?,
      note: json['note'] as String?,
      paidOn: json['paidOn'] as String? ?? '',
      receivedAt: json['receivedAt'] as String? ?? '',
    );
  }
}

class AccountPaymentMethods {
  static const all = ['cash', 'bank_transfer', 'upi', 'cheque', 'card', 'other'];

  static String title(String? code) {
    return switch (code) {
      'cash' => 'Cash',
      'bank_transfer' => 'Bank transfer',
      'upi' => 'UPI',
      'cheque' => 'Cheque',
      'card' => 'Card',
      'other' => 'Other',
      _ => code ?? '—',
    };
  }
}

class AccountPaymentStatuses {
  static String title(String code) {
    return switch (code) {
      'paid' => 'Paid',
      'partial' => 'Partially paid',
      'overdue' => 'Overdue',
      'void' => 'Void',
      'refunded' => 'Refunded',
      _ => 'Unpaid',
    };
  }
}
