-- Invented customers with a past, so that the risk score has something to work with. Leave this file out in production.
set search_path = takeed;
insert into customers (phone, name, delivered, refused, created_at) values
  ('+201000000011', 'منى عادل', 3, 0, now() - interval '200 days'),
  ('+201000000012', 'كريم سامي', 0, 2, now() - interval '90 days'),
  ('+201000000013', 'هالة فؤاد', 1, 1, now() - interval '60 days');
insert into orders (shop_order_id, customer_id, status, payment, total, currency, items, address_text, address, risk_score, risk_band, customer_ok, tracking, created_at, updated_at)
select 'BW-' || (1000 + n), c.id, s::order_status, 'cod', t, 'EGP', '[{"sku": "MUG-2", "name": "طقم مجات سيراميك", "quantity": 1, "price": 450}]', 'شارع سوريا عمارة 14، المهندسين، الجيزة',
       '{"city": "الجيزة", "area": "المهندسين", "street": "شارع سوريا", "building": "عمارة 14"}', 0, 'low', s = 'delivered', 'BX0' || n, now() - make_interval(days => d), now() - make_interval(days => d - 2)
from (values (1, '+201000000011', 'delivered', 450, 80), (2, '+201000000011', 'delivered', 1250, 50), (3, '+201000000011', 'delivered', 890, 25),
             (4, '+201000000012', 'refused', 2100, 70), (5, '+201000000012', 'refused', 1780, 40), (6, '+201000000013', 'delivered', 640, 45), (7, '+201000000013', 'refused', 990, 20)) v(n, p, s, t, d)
join customers c on c.phone = v.p;
