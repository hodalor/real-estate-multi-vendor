import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../models/models.dart';
import '../services/api.dart';
import '../widgets/common.dart';

class OrderDetailScreen extends StatefulWidget {
  final String orderId;
  final bool justPlaced;
  const OrderDetailScreen({super.key, required this.orderId, this.justPlaced = false});

  @override
  State<OrderDetailScreen> createState() => _OrderDetailScreenState();
}

class _OrderDetailScreenState extends State<OrderDetailScreen> {
  static const _flow = ['pending', 'confirmed', 'processing', 'ready_for_pickup', 'at_hub', 'shipped', 'delivered', 'receipt_confirmed'];
  Order? _order;
  String? _error;
  bool _cancelling = false;
  bool _confirming = false;
  List<Map<String, dynamic>> _messages = [];
  final _chatCtrl = TextEditingController();
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _chatCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final o = await Api.instance.order(widget.orderId);
      final msgs = await Api.instance.orderMessages(widget.orderId);
      if (mounted) setState(() {
        _order = o;
        _messages = msgs;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    }
  }

  Future<void> _cancel() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Cancel this order?'),
        content: const Text('Items will be returned to stock and you won\'t be charged.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Keep order')),
          TextButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Cancel order', style: TextStyle(color: AppColors.danger)),
          ),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _cancelling = true);
    try {
      final o = await Api.instance.cancelOrder(widget.orderId);
      setState(() => _order = o);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _cancelling = false);
    }
  }

  Future<void> _confirmReceipt() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Confirm receipt?'),
        content: const Text('This confirms you received the goods and releases the seller’s escrow funds.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Not yet')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Confirm')),
        ],
      ),
    );
    if (ok != true) return;
    setState(() => _confirming = true);
    try {
      final o = await Api.instance.confirmReceipt(widget.orderId);
      setState(() => _order = o);
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _confirming = false);
    }
  }

  Future<void> _sendChat() async {
    final text = _chatCtrl.text.trim();
    if (text.isEmpty) return;
    setState(() => _sending = true);
    try {
      final m = await Api.instance.postOrderMessage(widget.orderId, text);
      setState(() {
        _messages = [..._messages, m];
        _chatCtrl.clear();
      });
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _openDispute() async {
    final reasonCtrl = TextEditingController();
    final detailsCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Open dispute'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: reasonCtrl, decoration: const InputDecoration(labelText: 'Reason'), autofocus: true),
            TextField(controller: detailsCtrl, decoration: const InputDecoration(labelText: 'Details (optional)'), maxLines: 3),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Submit')),
        ],
      ),
    );
    if (ok != true || reasonCtrl.text.trim().isEmpty) return;
    try {
      await Api.instance.openDispute(widget.orderId, reason: reasonCtrl.text.trim(), details: detailsCtrl.text.trim());
      await _load();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Dispute opened')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = _order;
    return Scaffold(
      appBar: AppBar(title: Text(o?.orderNumber ?? 'Order')),
      body: _error != null
          ? EmptyState(icon: Icons.error_outline_rounded, title: _error!)
          : o == null
              ? const Center(child: CircularProgressIndicator())
              : ListView(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
                  children: [
                    if (widget.justPlaced) _successBanner(o),
                    _card(Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(children: [
                          Expanded(
                            child: Text('Placed ${formatDate(o.createdAt)}', style: const TextStyle(color: AppColors.text2)),
                          ),
                          Pill.status(o.status),
                        ]),
                        if (o.status != 'cancelled') ...[const SizedBox(height: 18), _tracker(o.status)],
                      ],
                    )),
                    const SizedBox(height: 12),
                    _card(Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Items', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 10),
                        for (final i in o.items)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 6),
                            child: Row(children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(10),
                                child: SizedBox(width: 52, height: 52, child: NetImage(i.image)),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  Text(i.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                                  Text('${formatPrice(i.price)} × ${i.quantity}', style: const TextStyle(color: AppColors.text2, fontSize: 12.5)),
                                ]),
                              ),
                              Text(formatPrice(i.price * i.quantity), style: const TextStyle(fontWeight: FontWeight.w700)),
                            ]),
                          ),
                        const Divider(height: 24),
                        _row('Subtotal', formatPrice(o.subtotal)),
                        _row('Delivery', o.deliveryFee == 0 ? 'Free' : formatPrice(o.deliveryFee)),
                        _row('Total', formatPrice(o.total), bold: true),
                      ],
                    )),
                    const SizedBox(height: 12),
                    _card(Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Delivery', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 8),
                        Text(o.shippingAddress['fullName'] ?? '', style: const TextStyle(fontWeight: FontWeight.w700)),
                        Text(
                          [o.shippingAddress['street'], o.shippingAddress['city'], o.shippingAddress['region'], o.shippingAddress['phone']]
                              .where((e) => e != null && '$e'.isNotEmpty)
                              .join('\n'),
                          style: const TextStyle(color: AppColors.text2, height: 1.5),
                        ),
                        const Divider(height: 24),
                        _row('Payment', paymentLabels[o.paymentMethod] ?? o.paymentMethod),
                        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                          const Text('Status', style: TextStyle(color: AppColors.text2)),
                          Pill.status(o.paymentStatus),
                        ]),
                      ],
                    )),
                    const SizedBox(height: 12),
                    _card(Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Order chat', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 10),
                        if (_messages.isEmpty)
                          const Text('No messages yet.', style: TextStyle(color: AppColors.text2))
                        else
                          for (final m in _messages)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Align(
                                alignment: (m['senderRole'] == 'customer') ? Alignment.centerRight : Alignment.centerLeft,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                  decoration: BoxDecoration(
                                    color: (m['senderRole'] == 'customer') ? AppColors.brand.withValues(alpha: 0.12) : AppColors.line,
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Text('${m['body'] ?? ''}', style: const TextStyle(fontSize: 13.5)),
                                ),
                              ),
                            ),
                        Row(children: [
                          Expanded(
                            child: TextField(
                              controller: _chatCtrl,
                              decoration: const InputDecoration(hintText: 'Write a message…', isDense: true),
                            ),
                          ),
                          IconButton(
                            onPressed: _sending ? null : _sendChat,
                            icon: const Icon(Icons.send_rounded),
                            color: AppColors.brand,
                          ),
                        ]),
                      ],
                    )),
                    if (o.status == 'delivered') ...[
                      const SizedBox(height: 16),
                      FilledButton(
                        onPressed: _confirming ? null : _confirmReceipt,
                        child: Text(_confirming ? 'Confirming…' : 'Confirm receipt'),
                      ),
                    ],
                    if (['shipped', 'delivered', 'at_hub', 'receipt_confirmed'].contains(o.status)) ...[
                      const SizedBox(height: 10),
                      OutlinedButton(onPressed: _openDispute, child: const Text('Open dispute')),
                    ],
                    if (o.cancellable) ...[
                      const SizedBox(height: 16),
                      OutlinedButton(
                        onPressed: _cancelling ? null : _cancel,
                        style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
                        child: Text(_cancelling ? 'Cancelling…' : 'Cancel order'),
                      ),
                    ],
                  ],
                ),
    );
  }

  Widget _successBanner(Order o) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: const Color(0xFFFFF1F3),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: const Color(0xFFFFE0E6)),
        ),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Icon(Icons.check_circle_rounded, color: AppColors.brand, size: 30),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Order placed!', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 4),
              Text('We\'ll call ${o.shippingAddress['phone']} to confirm delivery.', style: const TextStyle(color: AppColors.text2)),
            ]),
          ),
        ]),
      );

  Widget _tracker(String status) {
    final step = _flow.indexOf(status);
    return Row(
      children: [
        for (var i = 0; i < _flow.length; i++) ...[
          Column(children: [
            CircleAvatar(
              radius: 14,
              backgroundColor: i <= step ? AppColors.brand : AppColors.line,
              child: i < step
                  ? const Icon(Icons.check_rounded, size: 16, color: Colors.white)
                  : Text('${i + 1}',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: i <= step ? Colors.white : AppColors.text2)),
            ),
            const SizedBox(height: 6),
            Text(statusLabels[_flow[i]]!.split(' ').first,
                style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w600, color: i <= step ? AppColors.text : AppColors.text3)),
          ]),
          if (i < _flow.length - 1)
            Expanded(
              child: Container(
                height: 3,
                margin: const EdgeInsets.only(bottom: 20),
                color: i < step ? AppColors.brand : AppColors.line,
              ),
            ),
        ],
      ],
    );
  }

  Widget _card(Widget child) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppColors.line),
        ),
        child: child,
      );

  Widget _row(String l, String v, {bool bold = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          Text(l, style: TextStyle(color: bold ? AppColors.text : AppColors.text2, fontWeight: bold ? FontWeight.w800 : FontWeight.w500)),
          Text(v, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w600, fontSize: bold ? 16 : 14)),
        ]),
      );
}
