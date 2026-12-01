import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'app_update_service.dart';

/// Checks once after the first frame and shows an update dialog on top of
/// the app. [navigatorKey] must belong to the Navigator under MaterialApp.
class UpdateGate extends StatefulWidget {
  const UpdateGate({
    super.key,
    required this.navigatorKey,
    required this.child,
    this.service,
  });

  final GlobalKey<NavigatorState> navigatorKey;
  final Widget child;
  final AppUpdateService? service;

  @override
  State<UpdateGate> createState() => _UpdateGateState();
}

class _UpdateGateState extends State<UpdateGate> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _run());
  }

  Future<void> _run() async {
    final info = await (widget.service ?? AppUpdateService()).check();
    final ctx = widget.navigatorKey.currentContext;
    if (info == null || ctx == null || !ctx.mounted) return;
    await showDialog<void>(
      context: ctx,
      barrierDismissible: !info.force,
      builder: (dialogContext) => PopScope(
        canPop: !info.force,
        child: AlertDialog(
          title: const Text('Update available'),
          content: Text(
            info.force
                ? 'Version ${info.latest} is required to keep using the app.'
                : 'Version ${info.latest} is available.',
          ),
          actions: [
            if (!info.force)
              TextButton(
                onPressed: () => Navigator.of(dialogContext).pop(),
                child: const Text('Later'),
              ),
            FilledButton(
              onPressed: () => launchUrl(
                Uri.parse(info.storeUrl),
                mode: LaunchMode.externalApplication,
              ),
              child: const Text('Update'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
