-- ============================================================================
-- MYMART QUICK COMMERCE - ADD 2 NEW CATEGORIES & 31 MORE GROCERY ITEMS
-- Total catalog becomes: 12 Categories & 60 Products
-- Safe to run multiple times (idempotent ON CONFLICT DO UPDATE).
-- ============================================================================

-- 1. Add 2 New Popular Quick-Commerce Categories
INSERT INTO public.categories (id, name, slug, image_url, description, sort_order, is_active)
VALUES
  (
    'c1000000-0000-0000-0000-000000000011',
    'Tea, Coffee & Breakfast',
    'tea-coffee-breakfast',
    'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=500&q=80',
    'Assam chai, instant & filter coffee, cornflakes, oats and spreads',
    11,
    true
  ),
  (
    'c1000000-0000-0000-0000-000000000012',
    'Instant Food & Noodles',
    'instant-food-noodles',
    'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=500&q=80',
    '2-minute noodles, pasta, ready-to-eat meals, soups and sauces',
    12,
    true
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  image_url = EXCLUDED.image_url,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;

-- 2. Add 31 New Grocery Products (d1000000-...-000000000030 through 000000000060)
INSERT INTO public.products (
  id, name, slug, sku, brand, description, category_id, unit_label,
  selling_price_paise, mrp_paise, stock_quantity, low_stock_threshold,
  image_urls, is_active, is_featured
) VALUES
  -- Fruits & Vegetables (more staples)
  (
    'd1000000-0000-0000-0000-000000000030',
    'Nashik Red Onions (Pyaz)',
    'nashik-red-onions-pyaz',
    'FV-ONI-005',
    'FarmFresh',
    'Firm, pungent Nashik red onions essential for everyday Indian cooking and salads.',
    'c1000000-0000-0000-0000-000000000001',
    '1 kg',
    4200, -- ₹42
    5500, -- ₹55
    120,
    20,
    ARRAY['https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000031',
    'Fresh Pahadi Potatoes (Aloo)',
    'fresh-pahadi-potatoes-aloo',
    'FV-POT-006',
    'FarmFresh',
    'Clean, medium-sized starchy potatoes ideal for curries, fries, and parathas.',
    'c1000000-0000-0000-0000-000000000001',
    '1 kg',
    3500, -- ₹35
    4500, -- ₹45
    140,
    25,
    ARRAY['https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000032',
    'Fresh Green Coriander Leaves (Dhania)',
    'fresh-green-coriander-leaves-dhania',
    'FV-COR-007',
    'OrganicFarms',
    'Fragrant farm-picked green coriander bunch for chutneys and fresh garnishing.',
    'c1000000-0000-0000-0000-000000000001',
    '100 g Bunch',
    1500, -- ₹15
    2000, -- ₹20
    65,
    15,
    ARRAY['https://images.unsplash.com/photo-1588879460618-9249e7d947d1?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000033',
    'Mahabaleshwar Fresh Strawberries',
    'mahabaleshwar-fresh-strawberries',
    'FV-STR-008',
    'BerryBest',
    'Sweet, juicy ruby-red strawberries packed carefully in a ventilated punnet.',
    'c1000000-0000-0000-0000-000000000001',
    '200 g Pack',
    9900, -- ₹99
    12900, -- ₹129
    25,
    6,
    ARRAY['https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),

  -- Dairy & Bakery
  (
    'd1000000-0000-0000-0000-000000000034',
    'Amul Masti Dahi (Fresh Curd)',
    'amul-masti-dahi-fresh-curd',
    'DB-DAH-005',
    'Amul',
    'Thick, creamy homogenized dahi made from pure pasteurized milk with zero preservatives.',
    'c1000000-0000-0000-0000-000000000002',
    '400 g Cup',
    3500, -- ₹35
    3800, -- ₹38
    85,
    15,
    ARRAY['https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000035',
    'FarmFresh Brown Eggs (Pack of 6)',
    'farmfresh-brown-eggs-pack-of-6',
    'DB-EGG-006',
    'FarmFresh',
    'Protein-rich, hygienically cleaned farm fresh brown eggs in shock-proof tray.',
    'c1000000-0000-0000-0000-000000000002',
    '6 pcs Tray',
    6800, -- ₹68
    7800, -- ₹78
    55,
    10,
    ARRAY['https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000036',
    'Amul Processed Cheese Slices',
    'amul-processed-cheese-slices',
    'DB-CHS-007',
    'Amul',
    'Individually wrapped creamy cheddar cheese slices for burgers, toasts, and sandwiches.',
    'c1000000-0000-0000-0000-000000000002',
    '200 g (10 Slices)',
    13800, -- ₹138
    14500, -- ₹145
    48,
    10,
    ARRAY['https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000037',
    'Amul Pure Cow Ghee',
    'amul-pure-cow-ghee',
    'DB-GHE-008',
    'Amul',
    'Rich, aromatic granular pure cow ghee packed with traditional flavor and vitamins.',
    'c1000000-0000-0000-0000-000000000002',
    '500 ml Jar',
    32500, -- ₹325
    35000, -- ₹350
    40,
    8,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/037.jpg'],
    true,
    true
  ),

  -- Snacks & Munchies
  (
    'd1000000-0000-0000-0000-000000000038',
    'Kurkure Masala Munch Crunchy Puffs',
    'kurkure-masala-munch-crunchy-puffs',
    'SN-KUR-004',
    'Kurkure',
    'Chatpata spicy corn puffs tossed in authentic Indian masala seasoning.',
    'c1000000-0000-0000-0000-000000000003',
    '75 g Pack',
    2000, -- ₹20
    2000, -- ₹20
    110,
    20,
    ARRAY['https://images.unsplash.com/photo-1621447504864-d8686e12698c?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000039',
    'Sunfeast Dark Fantasy Choco Fills',
    'sunfeast-dark-fantasy-choco-fills',
    'SN-DFC-005',
    'Sunfeast',
    'Crisp golden baked cookies filled with rich molten Belgian chocolate creme.',
    'c1000000-0000-0000-0000-000000000003',
    '300 g Family Pack',
    12900, -- ₹129
    16000, -- ₹160
    65,
    12,
    ARRAY['https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000040',
    'Farmley Roasted Peri Peri Makhana',
    'farmley-roasted-peri-peri-makhana',
    'SN-MAK-006',
    'Farmley',
    'Guilt-free roasted fox nuts seasoned with fiery peri peri spices. Low calorie snack.',
    'c1000000-0000-0000-0000-000000000003',
    '85 g Jar',
    14900, -- ₹149
    19900, -- ₹199
    36,
    8,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/040.jpg'],
    true,
    false
  ),

  -- Cold Drinks & Juices
  (
    'd1000000-0000-0000-0000-000000000041',
    'Red Bull Energy Drink',
    'red-bull-energy-drink',
    'BEV-RDB-004',
    'Red Bull',
    'Vitalizes body and mind with caffeine, taurine, and B-group vitamins.',
    'c1000000-0000-0000-0000-000000000004',
    '250 ml Can',
    12500, -- ₹125
    12500, -- ₹125
    90,
    18,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/041.jpg'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000042',
    'Sprite Lemon-Lime Refreshing Drink',
    'sprite-lemon-lime-refreshing-drink',
    'BEV-SPR-005',
    'Sprite',
    'Crisp, clear lemon-lime soda that cuts through thirst instantly.',
    'c1000000-0000-0000-0000-000000000004',
    '750 ml Bottle',
    4000, -- ₹40
    4500, -- ₹45
    100,
    20,
    ARRAY['https://images.unsplash.com/photo-1625772299848-391b6a87d7b3?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000043',
    'Nescafe Intense Cafe Cold Coffee Can',
    'nescafe-intense-cafe-cold-coffee-can',
    'BEV-NES-006',
    'Nescafe',
    'Rich, creamy ready-to-drink chilled cold coffee crafted with roasted Arabica beans.',
    'c1000000-0000-0000-0000-000000000004',
    '180 ml Can',
    4500, -- ₹45
    5000, -- ₹50
    75,
    15,
    ARRAY['https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),

  -- Atta, Rice & Dal
  (
    'd1000000-0000-0000-0000-000000000044',
    'Fortune Sunlite Refined Sunflower Oil',
    'fortune-sunlite-refined-sunflower-oil',
    'ST-FOR-004',
    'Fortune',
    'Light, healthy cooking oil fortified with vitamins A and D for everyday frying and cooking.',
    'c1000000-0000-0000-0000-000000000005',
    '1 L Pouch',
    13900, -- ₹139
    16500, -- ₹165
    80,
    15,
    ARRAY['https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000045',
    'Tata Sampann Unpolished Moong Dal',
    'tata-sampann-unpolished-moong-dal',
    'ST-MOO-005',
    'Tata Sampann',
    'Naturally nutritious yellow split moong dal with zero artificial polish or oil.',
    'c1000000-0000-0000-0000-000000000005',
    '1 kg Pack',
    15800, -- ₹158
    18500, -- ₹185
    50,
    10,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/045.jpg'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000046',
    'Madhur Pure & Hygienic Sugar',
    'madhur-pure-hygienic-sugar',
    'ST-SUG-006',
    'Madhur',
    'Sulphur-free, sparkling white crystal sugar processed untouched by hand.',
    'c1000000-0000-0000-0000-000000000005',
    '1 kg Pack',
    5200, -- ₹52
    6200, -- ₹62
    95,
    20,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/046.jpg'],
    true,
    false
  ),

  -- Masala & Spices
  (
    'd1000000-0000-0000-0000-000000000047',
    'Everest Kashmiri Lal Mirch Powder',
    'everest-kashmiri-lal-mirch-powder',
    'SP-MIR-004',
    'Everest',
    'Vibrant red chilli powder offering rich natural color with mild pleasant heat.',
    'c1000000-0000-0000-0000-000000000006',
    '100 g Box',
    9200, -- ₹92
    10500, -- ₹105
    65,
    12,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/047.jpg'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000048',
    'Tata Sampann Whole Cumin Seeds (Jeera)',
    'tata-sampann-whole-cumin-seeds-jeera',
    'SP-JEE-005',
    'Tata Sampann',
    'Aromatic, essential-oil rich unpolished cumin seeds for tadka and biryanis.',
    'c1000000-0000-0000-0000-000000000006',
    '200 g Pack',
    13500, -- ₹135
    16000, -- ₹160
    55,
    10,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/048.jpg'],
    true,
    false
  ),

  -- Personal Care
  (
    'd1000000-0000-0000-0000-000000000049',
    'Dove Cream Beauty Bathing Bar (Pack of 3)',
    'dove-cream-beauty-bathing-bar-pack-of-3',
    'PC-DOV-003',
    'Dove',
    'Contains 1/4 moisturizing cream to leave skin softer, smoother, and nourished.',
    'c1000000-0000-0000-0000-000000000007',
    '3 x 100 g Pack',
    18500, -- ₹185
    21000, -- ₹210
    60,
    12,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/049.jpg'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000050',
    'Nivea Soft Light Moisturizing Cream',
    'nivea-soft-light-moisturizing-cream',
    'PC-NIV-004',
    'Nivea',
    'Fast-absorbing moisturizing cream enriched with Vitamin E and Jojoba Oil.',
    'c1000000-0000-0000-0000-000000000007',
    '200 ml Tub',
    29900, -- ₹299
    36500, -- ₹365
    42,
    8,
    ARRAY['https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),

  -- Household Essentials
  (
    'd1000000-0000-0000-0000-000000000051',
    'Lizol Disinfectant Surface & Floor Cleaner (Citrus)',
    'lizol-disinfectant-surface-floor-cleaner-citrus',
    'HH-LIZ-003',
    'Lizol',
    'Kills 99.9% illness-causing germs and leaves a fresh citrus fragrance.',
    'c1000000-0000-0000-0000-000000000008',
    '1 L Bottle',
    19900, -- ₹199
    22500, -- ₹225
    55,
    10,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/051.jpg'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000052',
    'Harpic Power Plus Toilet Cleaner',
    'harpic-power-plus-toilet-cleaner',
    'HH-HAR-004',
    'Harpic',
    '10x better yellowish stain removal and kills 99.9% bacteria.',
    'c1000000-0000-0000-0000-000000000008',
    '1 L Bottle',
    18900, -- ₹189
    21500, -- ₹215
    65,
    12,
    ARRAY['https://images.unsplash.com/photo-1563453392212-326f5e854473?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),

  -- Baby Care
  (
    'd1000000-0000-0000-0000-000000000053',
    'Cerelac Wheat Apple Baby Cereal (Stage 1)',
    'cerelac-wheat-apple-baby-cereal-stage-1',
    'BC-CER-003',
    'Nestle',
    'Iron-fortified complementary baby food for infants from 6 months onward.',
    'c1000000-0000-0000-0000-000000000009',
    '300 g Box',
    26500, -- ₹265
    28500, -- ₹285
    32,
    6,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/053.jpg'],
    true,
    false
  ),

  -- Chocolates & Sweets
  (
    'd1000000-0000-0000-0000-000000000054',
    'Nestle KitKat Crispy Wafer Fingers (Share Pack)',
    'nestle-kitkat-crispy-wafer-fingers-share-pack',
    'SW-KIT-004',
    'Nestle',
    'Crunchy wafer fingers covered with smooth milk chocolate. Perfect break snack.',
    'c1000000-0000-0000-0000-000000000010',
    '150 g Pack',
    9900, -- ₹99
    12000, -- ₹120
    85,
    15,
    ARRAY['https://images.unsplash.com/photo-1511381939415-e44015466834?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),

  -- Category 11: Tea, Coffee & Breakfast
  (
    'd1000000-0000-0000-0000-000000000055',
    'Tata Tea Gold Assam CTC Leaf',
    'tata-tea-gold-assam-ctc-leaf',
    'TB-TAT-001',
    'Tata Tea',
    'Rich Assam CTC blended with 15% long leaves for irresistible aroma and taste.',
    'c1000000-0000-0000-0000-000000000011',
    '500 g Pack',
    27500, -- ₹275
    31000, -- ₹310
    65,
    12,
    ARRAY['https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000056',
    'Nescafe Classic Instant Coffee Jar',
    'nescafe-classic-instant-coffee-jar',
    'TB-NES-002',
    'Nescafe',
    '100% pure coffee granules roasted for unmistakable rich aroma and bold flavor.',
    'c1000000-0000-0000-0000-000000000011',
    '90 g Glass Jar',
    29500, -- ₹295
    34000, -- ₹340
    45,
    10,
    ARRAY['https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000057',
    'Kelloggs Corn Flakes Original',
    'kelloggs-corn-flakes-original',
    'TB-KEL-003',
    'Kelloggs',
    'Crunchy golden toasted corn flakes enriched with Iron and 8 essential B vitamins.',
    'c1000000-0000-0000-0000-000000000011',
    '475 g Box',
    18500, -- ₹185
    21000, -- ₹210
    50,
    10,
    ARRAY['https://images.unsplash.com/photo-1521483451569-e33803c0330c?auto=format&fit=crop&w=600&q=80'],
    true,
    false
  ),

  -- Category 12: Instant Food & Noodles
  (
    'd1000000-0000-0000-0000-000000000058',
    'Maggi 2-Minute Masala Instant Noodles (Pack of 4)',
    'maggi-2-minute-masala-instant-noodles-pack-of-4',
    'IF-MAG-001',
    'Maggi',
    'Indias favorite masala noodles with roasted spices and signature tastemaker.',
    'c1000000-0000-0000-0000-000000000012',
    '280 g (4 Packs)',
    5600, -- ₹56
    6000, -- ₹60
    150,
    30,
    ARRAY['https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=600&q=80'],
    true,
    true
  ),
  (
    'd1000000-0000-0000-0000-000000000059',
    'Kissan Fresh Tomato Ketchup',
    'kissan-fresh-tomato-ketchup',
    'IF-KIS-002',
    'Kissan',
    'Tangy, thick tomato ketchup made from 100% real juicy farm-picked tomatoes.',
    'c1000000-0000-0000-0000-000000000012',
    '900 g Bottle',
    13200, -- ₹132
    15500, -- ₹155
    60,
    12,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/059.jpg'],
    true,
    false
  ),
  (
    'd1000000-0000-0000-0000-000000000060',
    'Saffola Masala Oats (Classic Masala)',
    'saffola-masala-oats-classic-masala',
    'IF-SAF-003',
    'Saffola',
    'Wholegrain oats cooked in 3 minutes with crunchy vegetables and classic Indian masala.',
    'c1000000-0000-0000-0000-000000000012',
    '500 g Pack',
    17900, -- ₹179
    21000, -- ₹210
    45,
    10,
    ARRAY['https://cdn.jsdelivr.net/gh/shashikanttripathi580/mymart-quick-commerce@5d023ca/apps/admin-dashboard/public/products/060.jpg'],
    true,
    false
  )
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  brand = EXCLUDED.brand,
  description = EXCLUDED.description,
  category_id = EXCLUDED.category_id,
  unit_label = EXCLUDED.unit_label,
  selling_price_paise = EXCLUDED.selling_price_paise,
  mrp_paise = EXCLUDED.mrp_paise,
  stock_quantity = EXCLUDED.stock_quantity,
  image_urls = EXCLUDED.image_urls,
  is_active = EXCLUDED.is_active,
  is_featured = EXCLUDED.is_featured;
