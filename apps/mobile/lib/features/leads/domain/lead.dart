class LeadCategorySpecRow {
  const LeadCategorySpecRow({required this.label, required this.value});

  final String label;
  final String value;

  factory LeadCategorySpecRow.fromJson(Map<String, dynamic> json) => LeadCategorySpecRow(
        label: json['label'] as String? ?? '',
        value: json['value'] as String? ?? '',
      );

  Map<String, dynamic> toJson() => {'label': label, 'value': value};
}

class Lead {
  const Lead({
    required this.id,
    required this.leadNumber,
    required this.lifecycleStatus,
    required this.version,
    required this.updatedAt,
    this.title,
    this.customerName,
    this.primaryPhone,
    this.primaryEmail,
    this.city,
    this.district,
    this.requirement,
    this.note,
    this.sourceId,
    this.sourceName,
    this.categoryId,
    this.categoryName,
    this.productCategoryId,
    this.productCategoryName,
    this.productCategoryTermsText,
    this.productCategorySpecTemplate = const [],
    this.quality,
    this.estimatedValueMinor,
    this.currency = 'INR',
    this.ownerMembershipId,
    this.ownerName,
    this.stageName,
    this.nextFollowUpAt,
    this.pipelineId,
    this.stageId,
    this.createdAt,
    this.lastActivityAt,
    this.lostReasonName,
    this.lostNotes,
    this.lostAt,
    this.activities = const [],
    this.followUps = const [],
    this.syncStatus,
  });

  final String id;
  final String leadNumber;
  final String? title;
  final String lifecycleStatus;
  final String? lostReasonName;
  final String? lostNotes;
  final DateTime? lostAt;
  final String? customerName;
  final String? primaryPhone;
  final String? primaryEmail;
  final String? city;
  final String? district;
  final String? requirement;
  final String? note;
  final String? sourceId;
  final String? sourceName;
  final String? categoryId;
  final String? categoryName;
  final String? productCategoryId;
  final String? productCategoryName;
  final String? productCategoryTermsText;
  final List<LeadCategorySpecRow> productCategorySpecTemplate;
  final String? quality;
  final int? estimatedValueMinor;
  final String currency;
  final String? ownerMembershipId;
  final String? ownerName;
  final String? stageName;
  final DateTime? nextFollowUpAt;
  final String? pipelineId;
  final String? stageId;
  final DateTime? createdAt;
  final DateTime? lastActivityAt;
  final List<LeadActivity> activities;
  final List<LeadFollowUp> followUps;
  final int version;
  final DateTime updatedAt;
  final String? syncStatus;

  bool get isPendingSync =>
      syncStatus == 'pending' || leadNumber == 'LOCAL';

  bool get hasConflict => syncStatus == 'conflict';

  String get displayName {
    if (customerName != null && customerName!.trim().isNotEmpty) {
      return customerName!;
    }
    if (title != null && title!.trim().isNotEmpty) {
      return title!;
    }
    return leadNumber;
  }

  String? get locationLabel {
    final parts = [
      city,
      district,
    ].where((part) => part != null && part.trim().isNotEmpty).toList();
    return parts.isEmpty ? null : parts.join(', ');
  }

  String get valueLabel {
    final minor = estimatedValueMinor;
    if (minor == null) {
      return '—';
    }
    final rupees = minor / 100;
    return '$currency ${rupees.toStringAsFixed(rupees.truncateToDouble() == rupees ? 0 : 2)}';
  }
}

class LeadActivity {
  const LeadActivity({
    required this.id,
    required this.type,
    required this.occurredAt,
    this.subject,
    this.body,
    this.actorName,
    this.syncStatus,
  });

  final String id;
  final String type;
  final String? subject;
  final String? body;
  final DateTime occurredAt;
  final String? actorName;
  final String? syncStatus;
}

class LeadFollowUp {
  const LeadFollowUp({
    required this.id,
    required this.title,
    required this.dueAt,
    required this.priority,
    required this.status,
    required this.assignedToMembershipId,
    required this.version,
    this.type = FollowUpTypes.call,
    this.notes,
    this.assigneeName,
    this.completedAt,
    this.leadId,
    this.leadNumber,
    this.leadTitle,
    this.leadCustomerName,
    this.leadCity,
    this.leadDistrict,
    this.leadPhone,
    this.overdue = false,
    this.rescheduleCount = 0,
    this.engineBucket,
    this.syncStatus,
    this.updatedAt,
  });

  final String id;
  final String type;
  final String title;
  final String? notes;
  final DateTime dueAt;
  final int priority;
  final String status;
  final String assignedToMembershipId;
  final String? assigneeName;
  final DateTime? completedAt;
  final String? leadId;
  final String? leadNumber;
  final String? leadTitle;
  final String? leadCustomerName;
  final String? leadCity;
  final String? leadDistrict;

  /// The lead's primary phone, so the calendar agenda can dial without
  /// loading the lead first. Null when the lead has no number on file.
  final String? leadPhone;
  final bool overdue;
  final int rescheduleCount;
  final String? engineBucket;
  final int version;
  final String? syncStatus;
  final DateTime? updatedAt;

  bool get isPending => status == 'pending';
  bool get isPendingSync => syncStatus == 'pending';
  bool get hasConflict => syncStatus == 'conflict';

  String? get leadLocationLabel {
    final parts = [
      leadCity,
      leadDistrict,
    ].where((part) => part != null && part.trim().isNotEmpty).toList();
    return parts.isEmpty ? null : parts.join(', ');
  }
}

class FollowUpTypes {
  static const call = 'call';
  static const whatsapp = 'whatsapp';
  static const visit = 'visit';
  static const meeting = 'meeting';
  static const all = [call, whatsapp, visit, meeting];

  static String title(String code) {
    return switch (code) {
      call => 'Call',
      whatsapp => 'WhatsApp',
      visit => 'Visit',
      meeting => 'Meeting',
      _ => 'Follow-up',
    };
  }
}

class LeadStaffOption {
  const LeadStaffOption({
    required this.id,
    required this.fullName,
    this.designation,
  });

  final String id;
  final String fullName;
  final String? designation;
}

class LeadSourceOption {
  const LeadSourceOption({
    required this.id,
    required this.code,
    required this.name,
  });

  final String id;
  final String code;
  final String name;
}

class LeadCategoryOption {
  const LeadCategoryOption({
    required this.id,
    required this.code,
    required this.name,
  });

  final String id;
  final String code;
  final String name;
}

class LeadQualityChoice {
  const LeadQualityChoice({
    required this.code,
    required this.name,
  });

  final String code;
  final String name;
}

/// Kerala's 14 districts — the fixed option list for the lead "District" field.
class KeralaDistricts {
  static const all = [
    'Thiruvananthapuram',
    'Kollam',
    'Pathanamthitta',
    'Alappuzha',
    'Kottayam',
    'Idukki',
    'Ernakulam',
    'Thrissur',
    'Palakkad',
    'Malappuram',
    'Kozhikode',
    'Wayanad',
    'Kannur',
    'Kasaragod',
  ];
}

/// Fixed chip options for the "Requirement" multi-select. Selected chips are
/// joined into Lead.requirement as a single comma-separated string.
class LeadRequirementOptions {
  static const all = [
    'Steel Doors',
    'FRP Doors',
    'Wooden Doors',
    'Windows',
    'Grills',
    'Gate',
    'Railing',
  ];
}

/// Fixed chip options for the "Note" multi-select. Selected chips are joined
/// into Lead.note as a single comma-separated string.
class LeadNoteOptions {
  static const all = [
    'Urgent',
    'Budget Conscious',
    'Site Visit Needed',
    'Ready to Purchase',
    'Repeat Customer',
    'Price Negotiation',
  ];
}

/// Splits a stored comma-separated chip value (e.g. "Steel Doors, Windows")
/// back into its selected chip labels for the multi-select UI.
Set<String> parseChipSelection(String? value) {
  if (value == null || value.trim().isEmpty) {
    return <String>{};
  }
  return value
      .split(',')
      .map((part) => part.trim())
      .where((part) => part.isNotEmpty)
      .toSet();
}

/// Joins selected chip labels back into the single stored string, preserving
/// a stable order (the order the options are presented in).
String joinChipSelection(Iterable<String> options, Set<String> selected) {
  return options.where(selected.contains).join(', ');
}

class LeadLookups {
  const LeadLookups({
    required this.qualities,
    required this.sources,
    required this.staff,
    this.categories = const [],
    this.productCategories = const [],
  });

  final List<LeadQualityChoice> qualities;
  final List<LeadSourceOption> sources;
  final List<LeadCategoryOption> categories;
  final List<LeadCategoryOption> productCategories;
  final List<LeadStaffOption> staff;
}

class CreateLeadInput {
  const CreateLeadInput({
    this.title,
    this.customerName,
    this.primaryPhone,
    this.primaryEmail,
    this.city,
    this.district,
    this.requirement,
    this.note,
    this.sourceId,
    this.categoryId,
    this.productCategoryId,
    this.quality,
    this.estimatedValueMinor,
    this.ownerMembershipId,
    this.followUpDueAt,
    this.followUpNotes,
    this.followUpType,
  });

  final String? title;
  final String? customerName;
  final String? primaryPhone;
  final String? primaryEmail;
  final String? city;
  final String? district;
  final String? requirement;
  final String? note;
  final String? sourceId;
  final String? categoryId;
  final String? productCategoryId;
  final String? quality;
  final int? estimatedValueMinor;
  final String? ownerMembershipId;
  final DateTime? followUpDueAt;
  final String? followUpNotes;
  final String? followUpType;
}
