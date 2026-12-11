-- ============================================================================
-- MEGA MART - RAZORPAY PAYMENT GATEWAY MIGRATION (005)
-- Isolated inside razorpay/supabase/ so it can be applied or rolled back cleanly.
-- Run this in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- ============================================================================

-- 1. Add Razorpay tracking columns to orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_signature TEXT;

-- 2. Prevent replay / duplicate use of the same Razorpay order or payment ID
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_unique_razorpay_order_id
  ON public.orders (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL AND TRIM(razorpay_order_id) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_unique_razorpay_payment_id
  ON public.orders (razorpay_payment_id)
  WHERE razorpay_payment_id IS NOT NULL AND TRIM(razorpay_payment_id) <> '';

-- 3. Extend payment_method constraint to allow 'COD', 'UPI', and 'RAZORPAY'
DO $$
DECLARE
  c_name TEXT;
BEGIN
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%payment_method%'
  LOOP
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT %I', c_name);
  END LOOP;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('COD', 'UPI', 'RAZORPAY'));

-- 4. Atomic Razorpay Paid Order Placement RPC
-- Note: Cryptographic HMAC-SHA256 verification MUST be done on your server/worker
-- BEFORE invoking this RPC with service_role or an authenticated session.
CREATE OR REPLACE FUNCTION public.place_razorpay_order(
  p_user_id UUID,
  p_address_id UUID,
  p_items JSONB,
  p_razorpay_order_id TEXT,
  p_razorpay_payment_id TEXT,
  p_razorpay_signature TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store public.store_settings%ROWTYPE;
  v_address public.customer_addresses%ROWTYPE;
  v_item RECORD;
  v_product public.products%ROWTYPE;
  v_subtotal INT := 0;
  v_delivery_fee INT := 0;
  v_total INT := 0;
  v_order_id UUID;
  v_order_number TEXT;
  v_date_prefix TEXT;
  v_seq_suffix TEXT;
  v_address_snapshot JSONB;
  v_existing public.orders%ROWTYPE;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required';
  END IF;

  IF NULLIF(TRIM(COALESCE(p_razorpay_order_id, '')), '') IS NULL
     OR NULLIF(TRIM(COALESCE(p_razorpay_payment_id, '')), '') IS NULL
     OR NULLIF(TRIM(COALESCE(p_razorpay_signature, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Razorpay order ID, payment ID, and signature are required';
  END IF;

  -- Idempotency check
  SELECT * INTO v_existing
  FROM public.orders
  WHERE razorpay_order_id = TRIM(p_razorpay_order_id)
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'total_paise', v_existing.total_paise,
      'payment_method', v_existing.payment_method,
      'payment_status', v_existing.payment_status,
      'order_status', v_existing.order_status,
      'idempotent', true
    );
  END IF;

  SELECT * INTO v_store FROM public.store_settings LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store settings not initialized';
  END IF;

  IF NOT v_store.is_store_open THEN
    RAISE EXCEPTION 'Store is currently closed';
  END IF;

  SELECT * INTO v_address
  FROM public.customer_addresses
  WHERE id = p_address_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Delivery address not found or does not belong to user';
  END IF;

  IF NOT (v_address.pincode = ANY(v_store.serviceable_pincodes)) THEN
    RAISE EXCEPTION 'Sorry, PIN code % is not serviceable for quick delivery', v_address.pincode;
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cannot place an empty order';
  END IF;

  v_address_snapshot := jsonb_build_object(
    'full_name', v_address.full_name,
    'phone', v_address.phone,
    'house_number', v_address.house_number,
    'street', v_address.street,
    'area', v_address.area,
    'landmark', v_address.landmark,
    'city', v_address.city,
    'state', v_address.state,
    'pincode', v_address.pincode
  );

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS (product_id UUID, quantity INT)
  LOOP
    IF v_item.quantity <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero';
    END IF;

    SELECT * INTO v_product FROM public.products WHERE id = v_item.product_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product % not found', v_item.product_id;
    END IF;
    IF NOT v_product.is_active THEN
      RAISE EXCEPTION 'Product % is not available', v_product.name;
    END IF;
    IF v_product.stock_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for %', v_product.name;
    END IF;

    v_subtotal := v_subtotal + (v_product.selling_price_paise * v_item.quantity);
  END LOOP;

  IF v_subtotal < v_store.minimum_order_paise THEN
    RAISE EXCEPTION 'Order subtotal is below minimum order amount';
  END IF;

  IF v_subtotal >= v_store.free_delivery_threshold_paise THEN
    v_delivery_fee := 0;
  ELSE
    v_delivery_fee := v_store.delivery_fee_paise;
  END IF;

  v_total := v_subtotal + v_delivery_fee;

  v_date_prefix := to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD');
  v_seq_suffix := LPAD((nextval('public.order_number_seq') % 100000)::TEXT, 5, '0');
  v_order_number := 'MYM-' || v_date_prefix || '-' || v_seq_suffix;

  INSERT INTO public.orders (
    order_number,
    user_id,
    address_snapshot,
    subtotal_paise,
    delivery_fee_paise,
    discount_paise,
    total_paise,
    payment_method,
    payment_status,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    order_status,
    is_stock_restored
  ) VALUES (
    v_order_number,
    p_user_id,
    v_address_snapshot,
    v_subtotal,
    v_delivery_fee,
    0,
    v_total,
    'RAZORPAY',
    'paid',
    TRIM(p_razorpay_order_id),
    TRIM(p_razorpay_payment_id),
    TRIM(p_razorpay_signature),
    'placed',
    false
  ) RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS (product_id UUID, quantity INT)
  LOOP
    SELECT * INTO v_product FROM public.products WHERE id = v_item.product_id;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_name_snapshot,
      product_image_snapshot,
      unit_label_snapshot,
      unit_price_paise,
      quantity,
      line_total_paise
    ) VALUES (
      v_order_id,
      v_product.id,
      v_product.name,
      COALESCE(v_product.image_urls[1], ''),
      v_product.unit_label,
      v_product.selling_price_paise,
      v_item.quantity,
      v_product.selling_price_paise * v_item.quantity
    );

    UPDATE public.products
    SET stock_quantity = stock_quantity - v_item.quantity,
        updated_at = NOW()
    WHERE id = v_item.product_id;
  END LOOP;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'total_paise', v_total,
    'payment_method', 'RAZORPAY',
    'payment_status', 'paid',
    'order_status', 'placed'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.place_razorpay_order(UUID, UUID, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_razorpay_order(UUID, UUID, JSONB, TEXT, TEXT, TEXT) TO service_role;
