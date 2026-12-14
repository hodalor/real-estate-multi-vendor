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
    _future = Api.instance.vendorInquiries();
  }

  Future<void> _refresh() async {
    setState(() => _future = Api.instance.vendorInquiries());
    await _future;
  }

  Future<void> _update(String id, String decision) async {
    try {
      await Api.instance.vendorUpdateInquiry(id, {'decision': decision});
      await _refresh();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Viewing requests')),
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
            final rows = snap.data ?? [];
            if (rows.isEmpty) {
              return const EmptyState(icon: Icons.event_available_outlined, title: 'No viewing requests yet');
            }
            return ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: rows.length,
              separatorBuilder: (_, _) => const SizedBox(height: 10),
              itemBuilder: (_, i) {
                final o = rows[i];
                final status = '${o['status'] ?? ''}';
                final product = o['product'] is Map ? o['product']['name'] : 'Listing';
                final customer = o['customer'] is Map ? o['customer']['name'] : 'Buyer';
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
                        Expanded(child: Text('$product', style: const TextStyle(fontWeight: FontWeight.w800))),
                        Pill.status(status),
                      ]),
                      const SizedBox(height: 6),
                      Text('$customer · ${o['preferredViewingAt'] ?? ''}',
                          style: const TextStyle(color: AppColors.text2, fontSize: 13)),
                      if (o['message'] != null && '${o['message']}'.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Text('${o['message']}'),
                      ],
                      if (status == 'pending' || status == 'new' || status == 'contacted') ...[
                        const SizedBox(height: 10),
                        Wrap(spacing: 8, children: [
                          FilledButton(onPressed: () => _update('${o['_id']}', 'accepted'), child: const Text('Accept')),
                          OutlinedButton(onPressed: () => _update('${o['_id']}', 'declined'), child: const Text('Decline')),
                        ]),
                      ],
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
