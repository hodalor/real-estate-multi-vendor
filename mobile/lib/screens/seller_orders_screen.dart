import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../services/api.dart';
import '../widgets/common.dart';

class SellerOrdersScreen extends StatefulWidget {
  const SellerOrdersScreen({super.key});

  @override
  State<SellerOrdersScreen> createState() => _SellerOrdersScreenState();
}

class _SellerOrdersScreenState extends State<SellerOrdersScreen> {
  late Future<List<Map<String, dynamic>>> _future;

  @override
  void initState() {
    super.initState();
    _future = Api.instance.vendorOrders();
  }

  Future<void> _refresh() async {
    setState(() => _future = Api.instance.vendorOrders());
    await _future;
  }

  Future<void> _update(String id, String status) async {
    try {
      await Api.instance.vendorUpdateOrder(id, {'status': status});
      await _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Lister inquiries')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snap.hasError) {
              return EmptyState(icon: Icons.error_outline, title: '${snap.error}');
            }
            final orders = snap.data ?? [];
            if (orders.isEmpty) {
              return const EmptyState(icon: Icons.inventory_2_outlined, title: 'No seller orders yet');
            }
            return ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: orders.length,
              separatorBuilder: (_, _) => const SizedBox(height: 10),
              itemBuilder: (_, i) {
                final o = orders[i];
                final status = '${o['status'] ?? ''}';
                return Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.line),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(children: [
                        Expanded(child: Text('${o['orderNumber']}', style: const TextStyle(fontWeight: FontWeight.w800))),
                        Pill.status(status),
                      ]),
                      const SizedBox(height: 6),
                      Text(formatPrice((o['total'] as num?)?.toDouble()), style: const TextStyle(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 10),
                      Wrap(spacing: 8, children: [
                        for (final s in ['confirmed', 'processing', 'ready_for_pickup'])
                          OutlinedButton(
                            onPressed: () => _update('${o['_id']}', s),
                            child: Text(statusLabels[s] ?? s),
                          ),
                      ]),
                    ],
                  ),
                );
              },
            );
          },
        ),
      ),
    );
  }
}
