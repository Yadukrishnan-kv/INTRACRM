/// Countdown to the expected delivery date, computed server-side (so the
/// label/state is always consistent with the backend's tenant-timezone clock).
class DeliveryCountdown {
  const DeliveryCountdown({required this.state, required this.label, this.daysRemaining});

  final String state;
  final int? daysRemaining;
  final String label;

  factory DeliveryCountdown.fromJson(Map<String, dynamic> json) {
    return DeliveryCountdown(
      state: json['state'] as String? ?? 'unscheduled',
      daysRemaining: json['daysRemaining'] as int?,
      label: json['label'] as String? ?? 'Not scheduled',
    );
  }
}

/// One confirmed order — a Won quotation plus its delivery-tracking dates.
class OrderRow {
  const OrderRow({
    required this.id,
    required this.leadId,
    required this.quotationId,
    required this.quotationNumber,
    required this.orderConfirmedOn,
    required this.version,
    required this.countdown,
    this.invoiceId,
    this.invoiceNumber,
    this.invoicePaymentStatus,
    this.customerName,
    this.customerPhone,
    this.totalMinor = 0,
    this.currency = 'INR',
    this.assigneeMembershipId,
    this.assigneeName,
    this.advancePaymentReceivedOn,
    this.expectedDeliveryOn,
    this.actualDeliveryOn,
    this.notes,
  });

  final String id;
  final String leadId;
  final String quotationId;
  final String quotationNumber;
  final String? invoiceId;
  final String? invoiceNumber;
  final String? invoicePaymentStatus;
  final String? customerName;
  final String? customerPhone;
  final int totalMinor;
  final String currency;
  final String? assigneeMembershipId;
  final String? assigneeName;
  final String orderConfirmedOn;
  final String? advancePaymentReceivedOn;
  final String? expectedDeliveryOn;
  final String? actualDeliveryOn;
  final String? notes;
  final int version;
  final DeliveryCountdown countdown;

  factory OrderRow.fromJson(Map<String, dynamic> json) {
    return OrderRow(
      id: json['id'] as String? ?? '',
      leadId: json['leadId'] as String? ?? '',
      quotationId: json['quotationId'] as String? ?? '',
      quotationNumber: json['quotationNumber'] as String? ?? '',
      invoiceId: json['invoiceId'] as String?,
      invoiceNumber: json['invoiceNumber'] as String?,
      invoicePaymentStatus: json['invoicePaymentStatus'] as String?,
      customerName: json['customerName'] as String?,
      customerPhone: json['customerPhone'] as String?,
      totalMinor: json['totalMinor'] as int? ?? 0,
      currency: json['currency'] as String? ?? 'INR',
      assigneeMembershipId: json['assigneeMembershipId'] as String?,
      assigneeName: json['assigneeName'] as String?,
      orderConfirmedOn: json['orderConfirmedOn'] as String? ?? '',
      advancePaymentReceivedOn: json['advancePaymentReceivedOn'] as String?,
      expectedDeliveryOn: json['expectedDeliveryOn'] as String?,
      actualDeliveryOn: json['actualDeliveryOn'] as String?,
      notes: json['notes'] as String?,
      version: json['version'] as int? ?? 1,
      countdown: DeliveryCountdown.fromJson(json['countdown'] as Map<String, dynamic>? ?? const {}),
    );
  }
}
