import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/widgets.dart';

import 'bootstrap.dart';
import 'core/config/app_env.dart';
import 'core/security/device_integrity.dart';
import 'core/security/device_integrity_factory.dart';
import 'features/security/presentation/compromised_device_app.dart';
import 'firebase_options.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await _initFirebase();
  final flavor = AppFlavor.fromEnvironment();
  final integrity = await createDeviceIntegrityProbe().check();
  if (shouldBlockCompromisedDevice(
    enforce: flavor.enforceDeviceIntegrity,
    integrity: integrity,
  )) {
    runApp(CompromisedDeviceApp(integrity: integrity));
    return;
  }
  await bootstrap();
}

/// Firebase is best-effort: platforms without generated options (Windows,
/// Linux) or a failed init must not stop the app from starting.
Future<void> _initFirebase() async {
  try {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
  } catch (e) {
    debugPrint('Firebase init skipped: $e');
  }
}
