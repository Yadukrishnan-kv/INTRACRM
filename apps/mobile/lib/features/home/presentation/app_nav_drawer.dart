import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../design_system/tokens/app_colors.dart';
import '../../../design_system/tokens/app_palette.dart';
import '../../../l10n/app_strings.dart';
import '../../../router/app_routes.dart';
import '../../auth/application/auth_controller.dart';
import '../../dashboard/domain/dashboard.dart';

class AppNavDrawer extends ConsumerWidget {
  const AppNavDrawer({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final path = GoRouterState.of(context).uri.path;
    final user = ref.watch(authControllerProvider).user;
    return Drawer(
      backgroundColor: context.palette.canvas,
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
          children: [
            Text(
              AppStrings.appTitle,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: AppColors.teal,
                fontWeight: FontWeight.w800,
              ),
            ),
            SizedBox(height: 4),
            Text(
              user?.fullName ?? user?.email ?? 'Workspace',
              style: TextStyle(color: context.palette.muted, fontSize: 13),
            ),
            const SizedBox(height: 16),
            _item(context, Icons.home_outlined, 'Home', path == AppRoutes.dashboard, () {
              Navigator.pop(context);
              context.go(AppRoutes.dashboard);
            }),
            _item(context, Icons.people_outline, AppStrings.leads, path == AppRoutes.leads, () {
              Navigator.pop(context);
              context.go(AppRoutes.leads);
            }),
            _item(context, Icons.bar_chart_outlined, AppStrings.reports, path == AppRoutes.reports, () {
              Navigator.pop(context);
              context.go(AppRoutes.reports);
            }),
            _item(context, Icons.menu, 'More', path == AppRoutes.settings, () {
              Navigator.pop(context);
              context.go(AppRoutes.settings);
            }),
            const SizedBox(height: 8),
            _item(context, Icons.search, AppStrings.search, path == AppRoutes.search, () {
              Navigator.pop(context);
              context.push(AppRoutes.search);
            }),
            if (user?.canReadFollowUp == true)
              _item(context, Icons.task_alt_outlined, 'Follow-ups', path == AppRoutes.tasks, () {
                Navigator.pop(context);
                context.push(AppRoutes.tasks);
              }),
            if (user?.canReadFollowUp == true)
              _item(context, Icons.event_available_outlined, AppStrings.followUpCalendar, path == AppRoutes.followUpCalendar, () {
                Navigator.pop(context);
                context.push(AppRoutes.followUpCalendar);
              }),
            if (user?.canReadTarget == true)
              _item(context, Icons.speed_outlined, AppStrings.monthlySalesTarget, path == AppRoutes.salesTarget, () {
                Navigator.pop(context);
                context.push(AppRoutes.salesTarget);
              }),
            if (user?.canReadIncentive == true)
              _item(context, Icons.card_giftcard_outlined, AppStrings.incentiveReport, path == AppRoutes.incentiveReport, () {
                Navigator.pop(context);
                context.push(AppRoutes.incentiveReport);
              }),
            if (user?.canReadQuotation == true)
              _item(context, Icons.request_quote_outlined, AppStrings.quotations, path.startsWith(AppRoutes.quotations), () {
                Navigator.pop(context);
                context.push(AppRoutes.quotations);
              }),
            if (user?.canReadBilling == true)
              _item(context, Icons.receipt_long_outlined, 'Accounts', path.startsWith(AppRoutes.accounts), () {
                Navigator.pop(context);
                context.push(AppRoutes.accounts);
              }),
            if (user?.canReadBilling == true)
              _item(context, Icons.local_shipping_outlined, 'Orders', path.startsWith(AppRoutes.orders), () {
                Navigator.pop(context);
                context.push(AppRoutes.orders);
              }),
            if (user?.canReadWarranty == true)
              _item(context, Icons.verified_outlined, AppStrings.warranties, path.startsWith(AppRoutes.warranties), () {
                Navigator.pop(context);
                context.push(AppRoutes.warranties);
              }),
            if (user?.canReadAttendance == true)
              _item(context, Icons.fingerprint, AppStrings.attendance, path.startsWith(AppRoutes.attendance), () {
                Navigator.pop(context);
                context.push(AppRoutes.attendance);
              }),
            if (user?.canReadLead == true)
              _item(context, Icons.view_kanban_outlined, AppStrings.pipeline, path == AppRoutes.pipeline, () {
                Navigator.pop(context);
                context.push(AppRoutes.pipeline);
              }),
            if (user?.canReadDashboard == true)
              _item(context, Icons.donut_large_outlined, 'MTD Performance', path.contains('/dashboard/sales'), () {
                Navigator.pop(context);
                context.push(AppRoutes.dashboardWidgetPath(DashboardWidgets.sales));
              }),
            if (user?.canReadPerformance == true)
              _item(context, Icons.emoji_events_outlined, 'Target & Achievement', path.startsWith(AppRoutes.performance), () {
                Navigator.pop(context);
                context.push(AppRoutes.performance);
              }),
            if (user?.canReadNotifications == true)
              _item(context, Icons.notifications_outlined, AppStrings.notifications, path == AppRoutes.notifications, () {
                Navigator.pop(context);
                context.push(AppRoutes.notifications);
              }),
          ],
        ),
      ),
    );
  }

  Widget _item(BuildContext context, IconData icon, String label, bool selected, VoidCallback onTap) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Material(
        color: selected ? context.palette.tealSoft : context.palette.card,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(
              children: [
                Icon(icon, size: 20, color: selected ? AppColors.teal : context.palette.muted),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    label,
                    style: TextStyle(
                      fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                      color: selected ? AppColors.teal : Theme.of(context).colorScheme.onSurface,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class MenuDrawerButton extends StatelessWidget {
  const MenuDrawerButton({super.key});

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: 'Menu',
      onPressed: () => Scaffold.of(context).openDrawer(),
      icon: const Icon(Icons.menu),
    );
  }
}
