-- Seed data for local development / manual testing.
-- NOT a Flyway migration - run explicitly:
--   docker exec -i ecommerce-postgres psql -U ecommerce -d ecommerce < seed.sql

INSERT INTO users (id, email, password_hash, full_name, role) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin@shop.test', '$2a$10$replace.with.bcrypt.hash', 'Admin One', 'ADMIN'),
  ('22222222-2222-2222-2222-222222222222', 'retailer@shop.test', '$2a$10$replace.with.bcrypt.hash', 'Retailer One', 'RETAILER'),
  ('33333333-3333-3333-3333-333333333333', 'customer@shop.test', '$2a$10$replace.with.bcrypt.hash', 'Customer One', 'CUSTOMER'),
  ('44444444-4444-4444-4444-444444444444', 'bulk@shop.test', '$2a$10$replace.with.bcrypt.hash', 'Bulk Buyer One', 'BULK_BUYER')
ON CONFLICT DO NOTHING;

INSERT INTO products (id, sku, name, description, category, price, retailer_id) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'SKU-001', 'Wireless Headphones', 'Noise-cancelling over-ear headphones with 40-hour battery life.', 'Electronics', 89.99, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'SKU-002', 'Running Shoes', 'Lightweight trail running shoes with grippy outsole.', 'Footwear', 64.50, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'SKU-003', 'Espresso Machine', 'Compact home espresso machine with 15-bar pump.', 'Home', 249.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'VOLT-KB1', 'Volt Cyber-Deck Mechanical Keyboard', 'Hot-swappable tactile mechanical keyboard with custom per-key RGB backlighting.', 'Gaming', 179.99, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000005', 'VOLT-MOU', 'Volt Precision Wireless Gaming Mouse', 'Ultra-lightweight 58g ergonomic wireless mouse with 26,000 DPI sensor.', 'Gaming', 79.99, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000006', 'STRD-SLD', 'Stride Recovery Slides', 'Dual-density EVA foam recovery slides designed for post-run foot decompression.', 'Footwear', 39.99, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000007', 'STRD-TRK', 'Stride Aero-Fit Track Pants', 'Breathable four-way stretch athletic track pants with zippered taper cuffs.', 'Apparel', 89.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000008', 'QUANT-RNG', 'Quantum Smart Ring Gen 3', 'Aero-grade titanium smart ring measuring heart rate, sleep cycles, and SpO2.', 'Electronics', 299.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000009', 'DRIP-MUG', 'Neon-Drip Smart Temperature Mug', 'App-controlled heated ceramic mug maintaining exact drinking temperature.', 'Home', 99.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000010', 'DRIP-KTL', 'Neon-Drip Gooseneck Electric Kettle', 'Precision pour-over gooseneck kettle with variable digital temperature control.', 'Home', 135.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000011', 'NEON-GLV', 'Cyber Haptic Touchscreen Gloves', 'Conductive microfiber touchscreen gloves with carbon-fiber knuckle guards.', 'Apparel', 59.99, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000012', 'NEON-CAP', 'LED Matrix Programmable Cap', 'Bluetooth-connected 5-panel cap featuring scrolling LED matrix display.', 'Accessories', 45.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000013', 'STRD-RUN', 'Stride Carbon-Plate Marathon Racers', 'Elite marathon racing shoes with curved carbon fiber propulsion plate.', 'Footwear', 189.99, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000014', 'STRD-WND', 'Stride Ultra-Light Ripstop Windbreaker', 'Packable 95g water-repellent ripstop windbreaker with laser-cut ventilation.', 'Apparel', 110.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000015', 'RETRO-CAM', 'Retro Instant Print Film Camera', 'Vintage-styled instant camera with dual optical glass lens and warm flash.', 'Electronics', 95.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000016', 'RETRO-SYN', 'Retro 8-Bit Chiptune Synthesizer', 'Pocket synthesizer workstation with authentic 8-bit sound chip and 16-step sequencer.', 'Gaming', 139.99, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000017', 'VOLT-DAC', 'Volt Hi-Fi Audiophile USB-C DAC', 'Dual ES9038Q2M DAC and balanced headphone amplifier delivering 32-bit/768kHz audio.', 'Electronics', 129.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000018', 'VOLT-PAD', 'Volt Cyber-Grip Pro Wireless Controller', 'Hall-effect anti-drift sticks, mechanical microswitch buttons, and rear paddles.', 'Gaming', 89.99, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000019', 'DRIP-LMP', 'Neon-Drip Cyberpunk Smart Ambient Lamp', 'Music-sync RGBIC desktop light bar with flowing gradient effects and voice control.', 'Home', 79.00, '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000020', 'DRIP-AIR', 'Neon-Drip Ultrasonic Aroma Diffuser', 'Whisper-quiet cool mist aroma diffuser with ambient glowing flame simulation.', 'Home', 69.99, '22222222-2222-2222-2222-222222222222')
ON CONFLICT DO NOTHING;

INSERT INTO inventory (product_id, available_stock, reserved_stock) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 100, 0),
  ('aaaaaaaa-0000-0000-0000-000000000002', 5, 0),
  ('aaaaaaaa-0000-0000-0000-000000000003', 20, 0),
  ('aaaaaaaa-0000-0000-0000-000000000004', 35, 0),
  ('aaaaaaaa-0000-0000-0000-000000000005', 80, 0),
  ('aaaaaaaa-0000-0000-0000-000000000006', 120, 0),
  ('aaaaaaaa-0000-0000-0000-000000000007', 60, 0),
  ('aaaaaaaa-0000-0000-0000-000000000008', 25, 0),
  ('aaaaaaaa-0000-0000-0000-000000000009', 40, 0),
  ('aaaaaaaa-0000-0000-0000-000000000010', 18, 0),
  ('aaaaaaaa-0000-0000-0000-000000000011', 65, 0),
  ('aaaaaaaa-0000-0000-0000-000000000012', 40, 0),
  ('aaaaaaaa-0000-0000-0000-000000000013', 30, 0),
  ('aaaaaaaa-0000-0000-0000-000000000014', 50, 0),
  ('aaaaaaaa-0000-0000-0000-000000000015', 22, 0),
  ('aaaaaaaa-0000-0000-0000-000000000016', 18, 0),
  ('aaaaaaaa-0000-0000-0000-000000000017', 35, 0),
  ('aaaaaaaa-0000-0000-0000-000000000018', 70, 0),
  ('aaaaaaaa-0000-0000-0000-000000000019', 50, 0),
  ('aaaaaaaa-0000-0000-0000-000000000020', 38, 0)
ON CONFLICT DO NOTHING;

-- Storefront presentation data (brand + list price/MRP). Idempotent: keyed by SKU, safe to re-run,
-- and a no-op for any SKU that is not present. Requires migration V5__catalog_search.sql.
UPDATE products p SET brand = v.brand, mrp = v.mrp
FROM (VALUES
  ('NEON-JKT',  'Neon Styles', 299.99),
  ('NEON-SNK',  'Neon Styles', 179.00),
  ('NEON-VSR',  'Neon Styles',  79.99),
  ('NEON-HOD',  'Neon Styles', 199.00),
  ('NEON-BAG',  'Neon Styles',  89.00),
  ('RETRO-CAS', 'Retro Tech',  110.00),
  ('RETRO-ARC', 'Retro Tech',  379.99),
  ('RETRO-CRT', 'Retro Tech',  150.00),
  ('RETRO-VMC', 'Retro Tech',  149.00),
  ('RETRO-MIC', 'Retro Tech',  199.00),
  ('SKU-001',   'Volt Audio',  139.99),
  ('SKU-002',   'Stride Labs',  99.00),
  ('SKU-003',   'Neon Drip',   329.00),
  ('VOLT-KB1',  'Volt Audio',  229.99),
  ('VOLT-MOU',  'Volt Audio',  109.99),
  ('STRD-SLD',  'Stride Labs',  55.00),
  ('STRD-TRK',  'Stride Labs', 119.00),
  ('QUANT-RNG', 'Volt Audio',  349.00),
  ('DRIP-MUG',  'Neon Drip',   129.00),
  ('DRIP-KTL',  'Neon Drip',   165.00),
  ('NEON-GLV',  'Neon Styles',  79.99),
  ('NEON-CAP',  'Neon Styles',  65.00),
  ('STRD-RUN',  'Stride Labs', 249.99),
  ('STRD-WND',  'Stride Labs', 140.00),
  ('RETRO-CAM', 'Retro Tech',  125.00),
  ('RETRO-SYN', 'Retro Tech',  189.99),
  ('VOLT-DAC',  'Volt Audio',  169.00),
  ('VOLT-PAD',  'Volt Audio',  119.99),
  ('DRIP-LMP',  'Neon Drip',   109.00),
  ('DRIP-AIR',  'Neon Drip',    89.99)
) AS v(sku, brand, mrp)
WHERE p.sku = v.sku;
