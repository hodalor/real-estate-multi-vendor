import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../core/config.dart';
import '../models/models.dart';

class ApiException implements Exception {
  final String message;
  final int? status;
  ApiException(this.message, [this.status]);
  @override
  String toString() => message;
}

class Api {
  Api._();
  static final instance = Api._();
  static const _tokenKey = 'heephomes_token';

  String? _token;
  String? get token => _token;

  Future<void> loadToken() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString(_tokenKey);
  }

  Future<void> setToken(String? t) async {
    _token = t;
    final prefs = await SharedPreferences.getInstance();
    t == null ? await prefs.remove(_tokenKey) : await prefs.setString(_tokenKey, t);
  }

  Future<Map<String, dynamic>> _request(String method, String path,
      {Map<String, dynamic>? body, Map<String, dynamic>? query}) async {
    final params = query?.map((k, v) => MapEntry(k, '$v'))?..removeWhere((_, v) => v.isEmpty || v == 'null');
    final uri = Uri.parse('${AppConfig.apiBase}$path').replace(queryParameters: params?.isEmpty ?? true ? null : params);
    final headers = {
      'Content-Type': 'application/json',
      if (_token != null) 'Authorization': 'Bearer $_token',
    };

    http.Response res;
    try {
      final req = http.Request(method, uri)..headers.addAll(headers);
      if (body != null) req.body = jsonEncode(body);
      res = await http.Response.fromStream(await req.send().timeout(const Duration(seconds: 20)));
    } catch (_) {
      throw ApiException('Unable to reach HeepHomes. Check your connection and try again.');
    }

    final data = res.body.isEmpty ? <String, dynamic>{} : jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode >= 400) throw ApiException(data['message'] ?? 'Something went wrong', res.statusCode);
    return data;
  }

  Future<StoreSettings> settings() async {
    final d = await _request('GET', '/settings');
    return StoreSettings.fromJson(d['settings'] as Map<String, dynamic>);
  }

  Future<List<Combo>> liveCombos() async {
    final d = await _request('GET', '/promotions');
    final promos = d['promotions'] as List? ?? [];
    return [
      for (final p in promos)
        for (final c in (p['combos'] as List? ?? [])) Combo.fromJson(c as Map<String, dynamic>),
    ];
  }

  // Catalog
  Future<List<Category>> categories() async {
    final d = await _request('GET', '/categories');
    return (d['categories'] as List).map((c) => Category.fromJson(c)).toList();
  }

  Future<({List<Product> products, int total, int pages})> products({
    String? q,
    String? category,
    String? sort,
    bool? featured,
    bool? flash,
    int page = 1,
    int limit = 20,
  }) async {
    final d = await _request('GET', '/products', query: {
      'q': q,
      'category': category,
      'sort': sort,
      'featured': featured,
      'flash': flash,
      'page': page,
      'limit': limit,
    });
    return (
      products: (d['products'] as List).map((p) => Product.fromJson(p)).toList(),
      total: d['total'] as int,
      pages: d['pages'] as int,
    );
  }

  Future<({Product product, List<Product> related})> product(String slug) async {
    final d = await _request('GET', '/products/$slug');
    return (
      product: Product.fromJson(d['product']),
      related: (d['related'] as List).map((p) => Product.fromJson(p)).toList(),
    );
  }

  // Auth
  Future<User> login(String email, String password) async {
    final d = await _request('POST', '/auth/login', body: {'email': email, 'password': password});
    await setToken(d['token']);
    return User.fromJson(d['user']);
  }

  Future<User> register(Map<String, dynamic> body) async {
    final d = await _request('POST', '/auth/register', body: body);
    await setToken(d['token']);
    return User.fromJson(d['user']);
  }

  Future<User> me() async => User.fromJson((await _request('GET', '/auth/me'))['user']);

  Future<void> saveAddresses(List<Map<String, dynamic>> addresses) =>
      _request('PATCH', '/auth/me', body: {'addresses': addresses});

  // Orders
  Future<Map<String, dynamic>> quote(List<CartItem> items) => _request('POST', '/orders/quote', body: {
        'items': items.map((i) => i.toOrderLine()).toList(),
      });

  Future<({Order order, String? authorizationUrl})> placeOrder({
    required List<CartItem> items,
    required Map<String, dynamic> address,
    required String paymentMethod,
    String? notes,
  }) async {
    final d = await _request('POST', '/orders', body: {
      'items': items.map((i) => i.toOrderLine()).toList(),
      'shippingAddress': address,
      'paymentMethod': paymentMethod,
      'notes': notes,
      'channel': 'mobile',
    });
    return (
      order: Order.fromJson(d['order']),
      authorizationUrl: d['payment']?['authorizationUrl'] as String?,
    );
  }

  Future<String?> resumePayment(String orderId) async {
    final d = await _request('POST', '/orders/$orderId/pay', body: {});
    return d['payment']?['authorizationUrl'] as String?;
  }

  Future<Map<String, dynamic>> verifyPayment(String reference) =>
      _request('GET', '/payments/verify/$reference');

  Future<List<Order>> myOrders() async {
    final d = await _request('GET', '/orders/mine', query: {'limit': 50});
    return (d['orders'] as List).map((o) => Order.fromJson(o)).toList();
  }

  Future<Order> order(String id) async => Order.fromJson((await _request('GET', '/orders/$id'))['order']);

  Future<Order> cancelOrder(String id) async =>
      Order.fromJson((await _request('POST', '/orders/$id/cancel', body: {}))['order']);

  Future<Order> confirmReceipt(String id) async =>
      Order.fromJson((await _request('POST', '/orders/$id/confirm-receipt', body: {}))['order']);

  Future<Map<String, dynamic>> applyVendor(Map<String, dynamic> body) =>
      _request('POST', '/vendors/apply', body: body);

  Future<Map<String, dynamic>?> myVendor() async {
    try {
      final d = await _request('GET', '/vendors/me/profile');
      return Map<String, dynamic>.from(d['vendor'] as Map);
    } catch (_) {
      return null;
    }
  }

  Future<Map<String, dynamic>> vendorDashboard() => _request('GET', '/vendor/dashboard');

  Future<List<Map<String, dynamic>>> vendorOrders() async {
    final d = await _request('GET', '/vendor/orders', query: {'limit': 50});
    return List<Map<String, dynamic>>.from(d['orders'] as List? ?? []);
  }

  Future<Map<String, dynamic>> vendorUpdateOrder(String id, Map<String, dynamic> body) =>
      _request('PATCH', '/vendor/orders/$id', body: body);

  Future<List<Map<String, dynamic>>> orderMessages(String orderId) async {
    final d = await _request('GET', '/orders/$orderId/messages');
    return List<Map<String, dynamic>>.from(d['messages'] as List? ?? []);
  }

  Future<Map<String, dynamic>> postOrderMessage(String orderId, String body) async {
    final d = await _request('POST', '/orders/$orderId/messages', body: {'body': body});
    return Map<String, dynamic>.from(d['message'] as Map);
  }

  Future<Map<String, dynamic>> openDispute(String orderId, {required String reason, String? details}) =>
      _request('POST', '/orders/$orderId/disputes', body: {'reason': reason, 'details': details});

  Future<Map<String, dynamic>> createInquiry({
    required String productId,
    required String preferredViewingAt,
    String? message,
    String? phone,
    String? email,
  }) =>
      _request('POST', '/inquiries', body: {
        'product': productId,
        'preferredViewingAt': preferredViewingAt,
        if (message != null) 'message': message,
        if (phone != null) 'phone': phone,
        if (email != null) 'email': email,
      });

  Future<List<Map<String, dynamic>>> myInquiries() async {
    final d = await _request('GET', '/inquiries/mine', query: {'limit': 50});
    return List<Map<String, dynamic>>.from(d['inquiries'] as List? ?? []);
  }

  Future<Map<String, dynamic>> respondInquiry(String id, String decision) =>
      _request('PATCH', '/inquiries/$id', body: {'decision': decision});

  Future<List<Map<String, dynamic>>> vendorInquiries() async {
    final d = await _request('GET', '/vendor/inquiries', query: {'limit': 50});
    return List<Map<String, dynamic>>.from(d['inquiries'] as List? ?? []);
  }

  Future<Map<String, dynamic>> vendorUpdateInquiry(String id, Map<String, dynamic> body) =>
      _request('PATCH', '/vendor/inquiries/$id', body: body);

  Future<Map<String, dynamic>> reportListing({required String productId, required String reason, String? details}) =>
      _request('POST', '/reports', body: {'product': productId, 'reason': reason, 'details': details});

  Future<Map<String, dynamic>> startChat(String productId) =>
      _request('POST', '/chats', body: {'product': productId});

  Future<List<Map<String, dynamic>>> myChats() async {
    final d = await _request('GET', '/chats');
    return List<Map<String, dynamic>>.from(d['conversations'] as List? ?? []);
  }

  Future<List<Map<String, dynamic>>> chatMessages(String id) async {
    final d = await _request('GET', '/chats/$id/messages', query: {'limit': 80});
    return List<Map<String, dynamic>>.from(d['messages'] as List? ?? []);
  }

  Future<Map<String, dynamic>> sendChat(String id, String body) =>
      _request('POST', '/chats/$id/messages', body: {'body': body});
}
