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
import '../application/account_providers.dart';
import '../domain/account.dart';

class RecordPaymentFormPage extends ConsumerStatefulWidget {
  const RecordPaymentFormPage({super.key, required this.invoiceId, this.paymentId});

  final String invoiceId;
  /// When set, the form edits this existing payment instead of recording a new one.
  final String? paymentId;

  @override
  ConsumerState<RecordPaymentFormPage> createState() => _RecordPaymentFormPageState();
}

class _RecordPaymentFormPageState extends ConsumerState<RecordPaymentFormPage> {
  final _amount = TextEditingController();
  final _note = TextEditingController();
  String? _method;
  DateTime _paidOn = DateTime.now();
  AccountInvoiceView? _invoice;
  AccountPayment? _editing;
  Failure? _failure;
  var _loading = true;
  var _saving = false;

  bool get _isEdit => widget.paymentId != null;

  @override
  void initState() {
    super.initState();
    _load();
    _amount.addListener(_onAmountChanged);
  }

  void _onAmountChanged() => setState(() {});

  @override
  void dispose() {
    _amount.removeListener(_onAmountChanged);
    _amount.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final result = await ref.read(accountApiProvider).detail(widget.invoiceId);
    if (!mounted) {
      return;
    }
    setState(() {
      _loading = false;
      switch (result) {
        case Success(:final value):
          _invoice = value.data.invoice;
          if (_isEdit) {
            final payment = value.data.payments.where((p) => p.id == widget.paymentId).firstOrNull;
            _editing = payment;
            if (payment != null) {
              _amount.text = (payment.amountMinor / 100).toStringAsFixed(2);
              _method = payment.method;
              _note.text = payment.note ?? '';
              _paidOn = DateTime.tryParse(payment.paidOn) ?? DateTime.now();
            }
          } else {
            _amount.text = (value.data.invoice.balanceMinor / 100).toStringAsFixed(2);
          }
        case Err(:final failure):
          _failure = failure;
      }
    });
  }

  /// Headroom for the amount field: editing doesn't lose the entry's own current amount.
  int _maxAmountMinor(AccountInvoiceView invoice) =>
      _isEdit ? invoice.balanceMinor + (_editing?.amountMinor ?? 0) : invoice.balanceMinor;

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _paidOn,
      firstDate: DateTime.now().subtract(const Duration(days: 365)),
      lastDate: DateTime.now(),
    );
    if (picked != null) {
      setState(() => _paidOn = picked);
    }
  }

  Future<void> _save() async {
    final invoice = _invoice;
    if (invoice == null) {
      return;
    }
    final rupees = double.tryParse(_amount.text.trim());
    if (rupees == null || rupees <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter a valid amount.')),
      );
      return;
    }
    final amountMinor = (rupees * 100).round();
    if (amountMinor > _maxAmountMinor(invoice)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Amount exceeds the outstanding balance.')),
      );
      return;
    }
    setState(() => _saving = true);
    final result = _isEdit
        ? await ref.read(accountApiProvider).updatePayment(
            widget.paymentId!,
            amountMinor: amountMinor,
            paidOn: _paidOn.toIso8601String().substring(0, 10),
            method: _method,
            note: _note.text.trim().isEmpty ? null : _note.text.trim(),
            version: _editing?.version,
          )
        : await ref.read(accountApiProvider).recordPayment(
            widget.invoiceId,
            amountMinor: amountMinor,
            paidOn: _paidOn.toIso8601String().substring(0, 10),
            method: _method,
            note: _note.text.trim().isEmpty ? null : _note.text.trim(),
          );
    if (!mounted) {
      return;
    }
    setState(() => _saving = false);
    if (result is Success) {
      await ref.read(accountListProvider.notifier).refresh();
      if (!mounted) {
        return;
      }
      context.pop(true);
    } else if (result is Err) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(result.failure.message)));
    }
  }

  /// Balance due minus whatever is currently typed, recomputed on every
  /// keystroke — never below zero even if the entered amount overshoots.
  int _remainingMinor(AccountInvoiceView invoice) {
    final entered = double.tryParse(_amount.text.trim()) ?? 0;
    final enteredMinor = (entered * 100).round();
    final remaining = _maxAmountMinor(invoice) - enteredMinor;
    return remaining < 0 ? 0 : remaining;
  }

  @override
  Widget build(BuildContext context) {
    final title = _isEdit ? 'Edit payment' : 'Record payment';
    if (ref.watch(authControllerProvider).user?.canRecordBillingPayment != true) {
      return AppScaffold(
        title: title,
        body: const AppErrorView(failure: UnexpectedFailure('You do not have permission to record payments.')),
      );
    }
    if (_loading) {
      return AppScaffold(title: title, body: const AppLoading());
    }
    final invoice = _invoice;
    if (_failure != null || invoice == null || (_isEdit && _editing == null)) {
      return AppScaffold(
        title: title,
        body: AppErrorView(failure: _failure ?? const UnexpectedFailure('Payment not found')),
      );
    }
    return AppScaffold(
      title: title,
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          Text(invoice.invoiceNumber, style: Theme.of(context).textTheme.titleMedium),
          Text('Balance due: ${minorToRupeesLabel(_remainingMinor(invoice))}'),
          const SizedBox(height: AppSpacing.md),
          AppTextField(
            controller: _amount,
            label: 'Amount (₹)',
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
          ),
          const SizedBox(height: AppSpacing.md),
          DropdownButtonFormField<String>(
            initialValue: _method,
            decoration: const InputDecoration(labelText: 'Method'),
            items: [
              for (final method in AccountPaymentMethods.all)
                DropdownMenuItem(value: method, child: Text(AccountPaymentMethods.title(method))),
            ],
            onChanged: (value) => setState(() => _method = value),
          ),
          const SizedBox(height: AppSpacing.md),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Paid on'),
            subtitle: Text(_paidOn.toIso8601String().substring(0, 10)),
            trailing: const Icon(Icons.calendar_today),
            onTap: _pickDate,
          ),
          const SizedBox(height: AppSpacing.sm),
          AppTextField(
            controller: _note,
            label: 'Note (optional, e.g. cheque #1234)',
            maxLines: 2,
          ),
          const SizedBox(height: AppSpacing.lg),
          AppButton(label: _isEdit ? 'Save changes' : 'Record payment', loading: _saving, onPressed: _save),
        ],
      ),
    );
  }
}
