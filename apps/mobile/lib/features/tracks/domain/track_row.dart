/// One audit-trail entry — shared by the per-lead `GET /leads/:leadId/tracks`
/// and the tenant-wide `GET /tracks` (the Activity Log).
class TrackRow {
  const TrackRow({
    required this.id,
    required this.action,
    required this.actionName,
    required this.resourceType,
    required this.createdAt,
    this.actorId,
    this.actorName,
    this.actorType,
    this.resourceId,
    this.summary,
    this.number,
    this.from,
    this.to,
  });

  final String id;
  final String action;
  final String actionName;
  final String resourceType;
  final DateTime createdAt;
  final String? actorId;
  final String? actorName;
  final String? actorType;
  final String? resourceId;
  final String? summary;
  final String? number;
  final String? from;
  final String? to;

  String get title => actionName.isNotEmpty ? actionName : action;

  factory TrackRow.fromJson(Map<String, dynamic> json) {
    return TrackRow(
      id: json['id'] as String,
      action: json['action'] as String? ?? '',
      actionName: json['actionName'] as String? ?? '',
      resourceType: json['resourceType'] as String? ?? '',
      createdAt:
          DateTime.tryParse(json['createdAt'] as String? ?? '') ?? DateTime.now(),
      actorId: json['actorId'] as String?,
      actorName: json['actorName'] as String?,
      actorType: json['actorType'] as String?,
      resourceId: json['resourceId'] as String?,
      summary: json['summary'] as String?,
      number: json['number'] as String?,
      from: json['from'] as String?,
      to: json['to'] as String?,
    );
  }
}
