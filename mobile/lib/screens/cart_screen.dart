import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../state/app_state.dart';
import '../widgets/common.dart';
import 'product_detail_screen.dart';
import 'shell.dart';

class CartScreen extends StatelessWidget {
  final bool standalone;
  const CartScreen({super.key, this.standalone = false});

  @override
  Widget build(BuildContext context) {
    final cart = context.watch<CartState>();

    return Scaffold(
      appBar: AppBar(title: Text('Saved${cart.count > 0 ? ' (${cart.count})' : ''}')),
      body: cart.items.isEmpty
          ? EmptyState(
              icon: Icons.favorite_outline_rounded,
              title: 'No saved homes yet',
              text: 'Browse listings and save the ones you want to revisit.',
              action: SizedBox(
                width: 200,
                child: FilledButton(
                  onPressed: () => standalone ? Navigator.pop(context) : Shell.goToTab(context, 0),
                  child: const Text('Browse homes'),
                ),
              ),
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                for (final item in cart.items)
                  Dismissible(
                    key: ValueKey(item.id),
                    direction: DismissDirection.endToStart,
                    onDismissed: (_) => cart.remove(item.id),
                    background: Container(
                      alignment: Alignment.centerRight,
                      padding: const EdgeInsets.only(right: 24),
                      margin: const EdgeInsets.only(bottom: 10),
                      decoration: BoxDecoration(color: AppColors.danger, borderRadius: BorderRadius.circular(18)),
                      child: const Icon(Icons.delete_outline_rounded, color: Colors.white),
                    ),
                    child: InkWell(
                      onTap: item.slug == null
                          ? null
                          : () => Navigator.of(context).push(
                                MaterialPageRoute(builder: (_) => ProductDetailScreen(slug: item.slug!)),
                              ),
                      child: Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: AppColors.line),
                        ),
                        child: Row(
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: SizedBox(width: 80, height: 80, child: NetImage(item.image)),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  if (item.brand != null)
                                    Text(item.brand!,
                                        style: const TextStyle(fontSize: 11, color: AppColors.brand, fontWeight: FontWeight.w700)),
                                  Text(item.name,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontWeight: FontWeight.w600, height: 1.3)),
                                  const SizedBox(height: 6),
                                  Text(formatPrice(item.price),
                                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                                  const SizedBox(height: 4),
                                  const Text('View listing', style: TextStyle(color: AppColors.brand, fontWeight: FontWeight.w600)),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
    );
  }
}
