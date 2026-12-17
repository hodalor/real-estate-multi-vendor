import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../services/api.dart';
import '../state/app_state.dart';
import '../widgets/common.dart';
import 'auth_screen.dart';
import 'sell_screen.dart';
import 'seller_orders_screen.dart';

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key});

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  Future<List<Map<String, dynamic>>>? _viewings;
  String? _loadedFor;

  void _load() => setState(() => _viewings = Api.instance.myInquiries());

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    final user = auth.user;

    if (user == null) {
      _viewings = null;
      _loadedFor = null;
      final site = context.watch<SettingsState>().settings.siteName;
      return Scaffold(
        appBar: AppBar(title: const Text('Account')),
        body: EmptyState(
          icon: Icons.person_outline_rounded,
          title: 'Sign in to $site',
          text: 'Book viewings, save homes and talk to listers.',
          action: Column(children: [
            SizedBox(
              width: 220,
              child: FilledButton(
                onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AuthScreen())),
                child: const Text('Sign in'),
              ),
            ),
            const SizedBox(height: 10),
            SizedBox(
              width: 220,
              child: OutlinedButton(
                onPressed: () => Navigator.of(context)
                    .push(MaterialPageRoute(builder: (_) => const AuthScreen(startOnRegister: true))),
                child: const Text('Create account'),
              ),
            ),
          ]),
        ),
      );
    }

    if (_loadedFor != user.id) {
      _loadedFor = user.id;
      _viewings = Api.instance.myInquiries();
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: RefreshIndicator(
        onRefresh: () async => _load(),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(22),
                gradient: const LinearGradient(colors: [AppColors.ink, Color(0xFF560672)]),
              ),
              child: Row(children: [
                CircleAvatar(
                  radius: 28,
                  backgroundColor: AppColors.brand,
                  child: Text(user.name[0].toUpperCase(),
                      style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(user.name, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
                    Text(user.email, style: TextStyle(color: Colors.white.withValues(alpha: 0.65))),
                  ]),
                ),
                IconButton(
                  onPressed: () => auth.logout(),
                  icon: const Icon(Icons.logout_rounded, color: Colors.white70),
                  tooltip: 'Sign out',
                ),
              ]),
            ),
            const SizedBox(height: 16),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const CircleAvatar(backgroundColor: AppColors.brand50, child: Icon(Icons.home_work_outlined, color: AppColors.brand)),
              title: Text(user.isVendor ? 'Lister status' : 'List on HeepHomes', style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text(user.isVendor ? 'View application and listing tips' : 'Apply as a home owner or agency'),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SellScreen())),
            ),
            if (user.isVendor)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const CircleAvatar(backgroundColor: AppColors.brand50, child: Icon(Icons.event_available_rounded, color: AppColors.brand)),
                title: const Text('Lister viewings', style: TextStyle(fontWeight: FontWeight.w700)),
                subtitle: const Text('Accept, decline or propose a time'),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SellerOrdersScreen())),
              ),
            const SizedBox(height: 16),
            const Text('My viewings', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            const SizedBox(height: 12),
            FutureBuilder<List<Map<String, dynamic>>>(
              future: _viewings,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) {
                  return const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator()));
                }
                if (snap.hasError) return Text('${snap.error}', style: const TextStyle(color: AppColors.danger));
                final rows = snap.data ?? [];
                if (rows.isEmpty) {
                  return const EmptyState(
                    icon: Icons.event_available_outlined,
                    title: 'No viewing requests yet',
                    text: 'Book a viewing from a listing and it will show up here.',
                  );
                }
                return Column(
                  children: [
                    for (final inq in rows)
                      Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: AppColors.line),
                        ),
                        child: Row(children: [
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text('${inq['product'] is Map ? inq['product']['name'] : 'Property'}',
                                  style: const TextStyle(fontWeight: FontWeight.w700)),
                              const SizedBox(height: 2),
                              Text(
                                '${inq['preferredViewingAt'] ?? ''} · ${inq['status'] ?? ''}',
                                style: const TextStyle(color: AppColors.text2, fontSize: 12.5),
                              ),
                            ]),
                          ),
                          Pill.status('${inq['status'] ?? ''}'),
                        ]),
                      ),
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
