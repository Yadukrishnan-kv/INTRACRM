import 'package:flutter/material.dart';

/// Which fields to hide before generating/sharing a quotation or invoice PDF.
class QuotationPdfOptions {
  const QuotationPdfOptions({this.hideDpMargin = false, this.hideProfit = false});

  final bool hideDpMargin;
  final bool hideProfit;
}

/// Lets the user pick which fields to hide before sharing a quotation/invoice
/// PDF — the plain "Share PDF" action stays as the one-tap, everything-visible
/// default; this is the customizable option. Returns null when cancelled.
Future<QuotationPdfOptions?> showQuotationPdfOptionsDialog(BuildContext context) {
  return showDialog<QuotationPdfOptions>(
    context: context,
    builder: (context) => const _QuotationPdfOptionsDialog(),
  );
}

class _QuotationPdfOptionsDialog extends StatefulWidget {
  const _QuotationPdfOptionsDialog();

  @override
  State<_QuotationPdfOptionsDialog> createState() => _QuotationPdfOptionsDialogState();
}

class _QuotationPdfOptionsDialogState extends State<_QuotationPdfOptionsDialog> {
  var _hideDpMargin = false;
  var _hideProfit = false;

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Download PDF'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Choose which fields to hide before generating the PDF.'),
          CheckboxListTile(
            value: _hideDpMargin,
            onChanged: (value) => setState(() => _hideDpMargin = value ?? false),
            title: const Text('Hide DP rate'),
            subtitle: const Text('Opening, DP Unit Price, DP Total, Margin %, Margin'),
            controlAffinity: ListTileControlAffinity.leading,
            contentPadding: EdgeInsets.zero,
          ),
          CheckboxListTile(
            value: _hideProfit,
            onChanged: (value) => setState(() => _hideProfit = value ?? false),
            title: const Text('Hide profit amount'),
            controlAffinity: ListTileControlAffinity.leading,
            contentPadding: EdgeInsets.zero,
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(
            context,
            QuotationPdfOptions(hideDpMargin: _hideDpMargin, hideProfit: _hideProfit),
          ),
          child: const Text('Download'),
        ),
      ],
    );
  }
}
