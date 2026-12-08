import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../services/api.dart';
import '../widgets/common.dart';

class SellScreen extends StatefulWidget {
  const SellScreen({super.key});

  @override
  State<SellScreen> createState() => _SellScreenState();
}

class _SellScreenState extends State<SellScreen> {
  final _shop = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();
  final _city = TextEditingController();
  final _about = TextEditingController();
  final _docUrl = TextEditingController();
  String _businessType = 'home_owner';
  Map<String, dynamic>? _existing;
  bool _loading = true;
  bool _busy = false;
  String? _msg;

  @override
  void initState() {
    super.initState();
    _boot();
  }

  Future<void> _boot() async {
    final v = await Api.instance.myVendor();
    if (mounted) {
      setState(() {
        _existing = v;
        _loading = false;
      });
    }
  }

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _msg = null;
    });
    try {
      final docs = _docUrl.text.trim().isEmpty
          ? <Map<String, String>>[]
          : [
              {
                'type': 'proof_of_address',
                'label': 'Proof of address',
                'url': _docUrl.text.trim(),
              }
            ];
      final d = await Api.instance.applyVendor({
        'shopName': _shop.text.trim(),
        'phone': _phone.text.trim(),
        'email': _email.text.trim(),
        'city': _city.text.trim(),
        'about': _about.text.trim(),
        'businessType': _businessType,
        'documents': docs,
      });
      setState(() {
        _existing = Map<String, dynamic>.from(d['vendor'] as Map);
        _msg = d['message']?.toString() ?? 'Submitted for approval';
      });
    } catch (e) {
      setState(() => _msg = '$e');
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('List on NovaHomes')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _existing != null
              ? ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    const Icon(Icons.home_work_outlined, size: 48, color: AppColors.brand),
                    const SizedBox(height: 12),
                    Text('${_existing!['shopName']}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 8),
                    Pill.status('${_existing!['status']}'),
                    const SizedBox(height: 12),
                    Text(
                      _existing!['status'] == 'pending'
                          ? 'Your home owner / agency application is under review. Once approved, you can publish property listings.'
                          : _existing!['status'] == 'approved'
                              ? 'You are approved. Manage listings on the NovaHomes web lister hub. Upload KYC docs there for a verified checkmark.'
                              : 'Application ${_existing!['status']}. ${_existing!['rejectionReason'] ?? ''}',
                      style: const TextStyle(color: AppColors.text2, height: 1.45),
                    ),
                  ],
                )
              : ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    const Text('Home owners & agencies', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 6),
                    const Text(
                      'Apply once as a home owner or agency. We review every application before you can list properties.',
                      style: TextStyle(color: AppColors.text2),
                    ),
                    const SizedBox(height: 16),
                    if (_msg != null)
                      Text(
                        _msg!,
                        style: TextStyle(
                          color: _msg!.contains('Submitted') || _msg!.contains('review') || _msg!.contains('approved')
                              ? AppColors.success
                              : AppColors.danger,
                        ),
                      ),
                    DropdownButtonFormField<String>(
                      value: _businessType,
                      decoration: const InputDecoration(labelText: 'I am a…'),
                      items: const [
                        DropdownMenuItem(value: 'home_owner', child: Text('Home owner')),
                        DropdownMenuItem(value: 'agency', child: Text('Agency')),
                      ],
                      onChanged: (v) => setState(() => _businessType = v ?? 'home_owner'),
                    ),
                    TextField(
                      controller: _shop,
                      decoration: InputDecoration(
                        labelText: _businessType == 'agency' ? 'Agency name' : 'Display name',
                      ),
                    ),
                    TextField(controller: _phone, decoration: const InputDecoration(labelText: 'Phone'), keyboardType: TextInputType.phone),
                    TextField(controller: _email, decoration: const InputDecoration(labelText: 'Email'), keyboardType: TextInputType.emailAddress),
                    TextField(controller: _city, decoration: const InputDecoration(labelText: 'City')),
                    TextField(controller: _about, decoration: const InputDecoration(labelText: 'About'), maxLines: 3),
                    TextField(controller: _docUrl, decoration: const InputDecoration(labelText: 'Document image URL (optional)')),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: _busy ? null : _submit,
                      child: Text(_busy ? 'Submitting…' : 'Submit for approval'),
                    ),
                    const SizedBox(height: 12),
                    const EmptyState(
                      icon: Icons.info_outline_rounded,
                      title: 'Tip',
                      text: 'Use the website lister hub for property listings, boosts and payouts after approval.',
                    ),
                  ],
                ),
    );
  }
}
