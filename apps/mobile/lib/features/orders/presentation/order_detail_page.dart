import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/error/failure.dart';
import '../../../core/error/result.dart';
import '../../../design_system/components/app_button.dart';
import '../../../design_system/components/app_error_view.dart';
import '../../../design_system/components/app_loading.dart';
import '../../../design_system/components/app_scaffold.dart';
import '../../../design_system/components/app_text_field.dart';
import '../../../design_system/tokens/app_spacing.dart';
import '../../auth/application/auth_controller.dart';
import '../../quotations/domain/quotation.dart' show minorToRupeesLabel;
import '../application/orders_providers.dart';
import '../domain/order.dart';

class OrderDetailPage extends ConsumerStatefulWidget {
  const OrderDetailPage({super.key, required this.orderId});

  final String orderId;

  @override
  ConsumerState<OrderDetailPage> createState() => _OrderDetailPageState();
}

class _OrderDetailPageState extends ConsumerState<OrderDetailPage> {
  final _notes = TextEditingController();
  DateTime? _orderConfirmedOn;
  DateTime? _advancePaymentReceivedOn;
  DateTime? _expectedDeliveryOn;
  DateTime? _actualDeliveryOn;
  OrderRow? _order;
  Failure? _failure;
  var _loading = true;
  var _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final result = await ref.read(ordersApiProvider).get(widget.orderId);
    if (!mounted) {
      return;
    }
    setState(() {
      _loading = false;
      switch (result) {
        case Success(:final value):
          final order = value.data;
          _order = order;
          _orderConfirmedOn = DateTime.tryParse(order.orderConfirmedOn);
          _advancePaymentReceivedOn = _tryParse(order.advancePaymentReceivedOn);
          _expectedDeliveryOn = _tryParse(order.expectedDeliveryOn);
          _actualDeliveryOn = _tryParse(order.actualDeliveryOn);
          _notes.text = order.notes ?? '';
        case Err(:final failure):
          _failure = failure;
      }
    });
  }

  DateTime? _tryParse(String? ymd) => ymd == null ? null : DateTime.tryParse(ymd);

  String _ymd(DateTime d) => d.toIso8601String().substring(0, 10);

  Future<void> _pickDate(DateTime? current, ValueChanged<DateTime> onPicked) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: current ?? DateTime.now(),
      firstDate: DateTime.now().subtract(const Duration(days: 730)),
      lastDate: DateTime.now().add(const Duration(days: 730)),
    );
    if (picked != null) {
      setState(() => onPicked(picked));
    }
  }

  Future<void> _save() async {
    final order = _order;
    final confirmedOn = _orderConfirmedOn;
    if (order == null || confirmedOn == null) {
      return;
    }
    setState(() => _saving = true);
    final result = await ref.read(ordersApiProvider).update(
      order.id,
      orderConfirmedOn: _ymd(confirmedOn),
      advancePaymentReceivedOn: _advancePaymentReceivedOn == null ? null : _ymd(_advancePaymentReceivedOn!),
      expectedDeliveryOn: _expectedDeliveryOn == null ? null : _ymd(_expectedDeliveryOn!),
      actualDeliveryOn: _actualDeliveryOn == null ? null : _ymd(_actualDeliveryOn!),
      notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
      version: order.version,
    );
    if (!mounted) {
      return;
    }
    setState(() => _saving = false);
    if (result is Success) {
      await ref.read(orderListProvider.notifier).refresh();
      if (!mounted) {
        return;
      }
      context.pop(true);
    } else if (result is Err) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(result.failure.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    const title = 'Order details';
    if (ref.watch(authControllerProvider).user?.canRecordBillingPayment != true) {
      return AppScaffold(
        title: title,
        body: const AppErrorView(failure: UnexpectedFailure('You do not have permission to manage orders.')),
      );
    }
    if (_loading) {
      return AppScaffold(title: title, body: const AppLoading());
    }
    final order = _order;
    final confirmedOn = _orderConfirmedOn;
    if (_failure != null || order == null || confirmedOn == null) {
      return AppScaffold(
        title: title,
        body: AppErrorView(failure: _failure ?? const UnexpectedFailure('Order not found')),
      );
    }
    return AppScaffold(
      title: order.quotationNumber,
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          Text(
            [
              if (order.customerName != null) order.customerName!,
              minorToRupeesLabel(order.totalMinor),
            ].join(' · '),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Order confirmed on'),
            subtitle: Text(_ymd(confirmedOn)),
            trailing: const Icon(Icons.calendar_today),
            onTap: () => _pickDate(confirmedOn, (d) => _orderConfirmedOn = d),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Advance payment received on'),
            subtitle: Text(_advancePaymentReceivedOn == null ? 'Not set' : _ymd(_advancePaymentReceivedOn!)),
            trailing: const Icon(Icons.calendar_today),
            onTap: () => _pickDate(_advancePaymentReceivedOn, (d) => _advancePaymentReceivedOn = d),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Expected delivery date'),
            subtitle: Text(_expectedDeliveryOn == null ? 'Not scheduled' : _ymd(_expectedDeliveryOn!)),
            trailing: const Icon(Icons.calendar_today),
            onTap: () => _pickDate(_expectedDeliveryOn, (d) => _expectedDeliveryOn = d),
          ),
          Wrap(
            spacing: 8,
            children: [
              for (final days in [10, 15, 20])
                ActionChip(
                  label: Text('+$days days'),
                  onPressed: () => setState(() => _expectedDeliveryOn = confirmedOn.add(Duration(days: days))),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Actual delivery date'),
            subtitle: Text(_actualDeliveryOn == null ? 'Not delivered yet' : _ymd(_actualDeliveryOn!)),
            trailing: const Icon(Icons.calendar_today),
            onTap: () => _pickDate(_actualDeliveryOn, (d) => _actualDeliveryOn = d),
          ),
          if (_actualDeliveryOn == null)
            AppButton(
              label: 'Mark delivered today',
              onPressed: () => setState(() => _actualDeliveryOn = DateTime.now()),
            )
          else
            TextButton(
              onPressed: () => setState(() => _actualDeliveryOn = null),
              child: const Text('Reopen (clear delivery date)'),
            ),
          const SizedBox(height: AppSpacing.md),
          AppTextField(controller: _notes, label: 'Notes (optional)', maxLines: 3),
          const SizedBox(height: AppSpacing.lg),
          AppButton(label: 'Save changes', loading: _saving, onPressed: _save),
        ],
      ),
    );
  }
}
