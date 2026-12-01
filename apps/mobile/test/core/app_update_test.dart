import 'package:flutter_test/flutter_test.dart';
import 'package:intra_leads/core/update/app_update_service.dart';

void main() {
  test('compareVersions is numeric', () {
    expect(compareVersions('1.0.10', '1.0.9'), greaterThan(0));
    expect(compareVersions('1.0', '1.0.0'), 0);
    expect(compareVersions('1.0.3+12', '1.0.3'), 0);
  });

  test('decideUpdate', () {
    AppUpdateInfo? d(String c, String l, String m) => decideUpdate(
        current: c, latest: l, minimum: m, storeUrl: 'https://x');
    expect(d('1.0.3', '1.0.3', ''), isNull);
    expect(d('1.0.3', '1.0.4', '')!.force, isFalse);
    expect(d('1.0.1', '1.0.4', '1.0.2')!.force, isTrue);
    expect(d('1.0.3', '', ''), isNull);
  });
}
