import 'package:firebase_remote_config/firebase_remote_config.dart';
import 'package:flutter/foundation.dart';
import 'package:package_info_plus/package_info_plus.dart';

/// What the update check found. [force] means the installed build is below
/// the minimum supported version and the dialog must not be dismissible.
class AppUpdateInfo {
  const AppUpdateInfo({
    required this.latest,
    required this.storeUrl,
    required this.force,
  });

  final String latest;
  final String storeUrl;
  final bool force;
}

/// Compares dotted versions numerically ("1.0.10" > "1.0.9"). Missing or
/// non-numeric parts count as 0. Build numbers (`+12`) are ignored.
int compareVersions(String a, String b) {
  List<int> parse(String v) => v
      .split('+')
      .first
      .split('.')
      .map((p) => int.tryParse(p.trim()) ?? 0)
      .toList();
  final pa = parse(a);
  final pb = parse(b);
  final len = pa.length > pb.length ? pa.length : pb.length;
  for (var i = 0; i < len; i++) {
    final x = i < pa.length ? pa[i] : 0;
    final y = i < pb.length ? pb[i] : 0;
    if (x != y) return x.compareTo(y);
  }
  return 0;
}

/// Pure decision, separated from Firebase so it can be unit tested.
AppUpdateInfo? decideUpdate({
  required String current,
  required String latest,
  required String minimum,
  required String storeUrl,
}) {
  if (latest.isEmpty || storeUrl.isEmpty) return null;
  final force = minimum.isNotEmpty && compareVersions(current, minimum) < 0;
  if (!force && compareVersions(current, latest) >= 0) return null;
  return AppUpdateInfo(latest: latest, storeUrl: storeUrl, force: force);
}

/// Reads Firebase Remote Config keys (set in the Firebase console):
///   latest_version_PLATFORM  e.g. "1.0.4"
///   min_version_PLATFORM     e.g. "1.0.2" (below this = forced update)
///   store_url_PLATFORM       Play Store / App Store link
/// where PLATFORM is `android` or `ios`.
class AppUpdateService {
  Future<AppUpdateInfo?> check() async {
    if (kIsWeb) return null;
    final String platform;
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        platform = 'android';
      case TargetPlatform.iOS:
        platform = 'ios';
      default:
        return null;
    }
    try {
      final rc = FirebaseRemoteConfig.instance;
      await rc.setConfigSettings(
        RemoteConfigSettings(
          fetchTimeout: const Duration(seconds: 10),
          minimumFetchInterval:
              kDebugMode ? Duration.zero : const Duration(hours: 1),
        ),
      );
      await rc.fetchAndActivate();
      final info = await PackageInfo.fromPlatform();
      return decideUpdate(
        current: info.version,
        latest: rc.getString('latest_version_$platform'),
        minimum: rc.getString('min_version_$platform'),
        storeUrl: rc.getString('store_url_$platform'),
      );
    } catch (e) {
      debugPrint('Update check skipped: $e');
      return null;
    }
  }
}
