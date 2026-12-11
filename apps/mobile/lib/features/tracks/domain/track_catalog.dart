/// GET /tracks/catalog — the full action/resource taxonomy, for filter dropdowns.
class TrackCatalog {
  const TrackCatalog({this.actions = const [], this.resources = const []});

  final List<TrackActionOption> actions;
  final List<String> resources;

  factory TrackCatalog.fromJson(Map<String, dynamic> json) {
    return TrackCatalog(
      actions: [
        for (final item in json['actions'] as List<dynamic>? ?? const [])
          if (item is Map<String, dynamic>) TrackActionOption.fromJson(item),
      ],
      resources: [
        for (final item in json['resources'] as List<dynamic>? ?? const [])
          if (item is String) item,
      ],
    );
  }
}

class TrackActionOption {
  const TrackActionOption({required this.action, required this.name, required this.description});

  final String action;
  final String name;
  final String description;

  factory TrackActionOption.fromJson(Map<String, dynamic> json) {
    return TrackActionOption(
      action: json['action'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String? ?? '',
    );
  }
}

/// Mirrors apps/web's resourceLabel() — a friendly title for a resource code.
String trackResourceLabel(String code) {
  const labels = {
    'lead': 'Lead',
    'quotation': 'Quotation',
    'follow_up': 'Follow-up',
    'session': 'Session',
    'page': 'Page',
    'comms_template': 'Comms template',
    'attendance': 'Attendance settings',
    'catalog': 'Catalog',
    'billing_customer': 'Billing customer',
    'billing_invoice': 'Invoice',
    'billing_payment': 'Payment',
    'staff': 'Staff',
    'team': 'Team',
    'warranty': 'Warranty',
    'notification': 'Notification',
    'site_visit': 'Site visit',
    'incentive_plan': 'Incentive plan',
    'target': 'Target',
    'role': 'Role',
    'membership': 'Membership',
  };
  return labels[code] ?? code.replaceAll('_', ' ');
}
