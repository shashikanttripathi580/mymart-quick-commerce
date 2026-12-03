-- ============================================================================
-- MEGA MART - MERCHANT UPI PAYMENT SUPPORT MIGRATION (002)
-- Run this in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- ============================================================================

-- 1. Store Merchant UPI ID & optional QR code URL on store_settings
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS upi_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS upi_qr_url TEXT NOT NULL DEFAULT '';

-- 2. Allow 'COD' and 'UPI' on orders + store customer UPI Ref / UTR
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS upi_ref_number TEXT;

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
  CHECK (payment_method IN ('COD', 'UPI'));

-- 3. Replace place_order RPC (backwards compatible defaults for COD)
DROP FUNCTION IF EXISTS public.place_order(UUID, JSONB);

CREATE OR REPLACE FUNCTION public.place_order(
  p_address_id UUID,
  p_items JSONB,
  p_payment_method TEXT DEFAULT 'COD',
  p_upi_ref TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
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
  v_random_suffix INT;
  v_address_snapshot JSONB;
  v_method TEXT;
  v_clean_upi_ref TEXT;
BEGIN
  -- 1. Verify authenticated user
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order';
  END IF;

  -- Validate payment method & UPI reference
  v_method := UPPER(COALESCE(NULLIF(TRIM(p_payment_method), ''), 'COD'));
  IF v_method NOT IN ('COD', 'UPI') THEN
    RAISE EXCEPTION 'Unsupported payment method: %', v_method;
  END IF;

  v_clean_upi_ref := NULLIF(TRIM(COALESCE(p_upi_ref, '')), '');
  IF v_method = 'UPI' AND (v_clean_upi_ref IS NULL OR length(v_clean_upi_ref) < 8) THEN
    RAISE EXCEPTION 'Please enter a valid UPI Ref / UTR number (at least 8 characters)';
  END IF;

  -- 2. Verify store settings
  SELECT * INTO v_store FROM public.store_settings LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store settings not initialized';
  END IF;

  IF NOT v_store.is_store_open THEN
    RAISE EXCEPTION 'Store is currently closed. Please check back later';
  END IF;

  -- 3. Verify and retrieve customer address
  SELECT * INTO v_address FROM public.customer_addresses
  WHERE id = p_address_id AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Delivery address not found or does not belong to user';
  END IF;

  -- 4. Check PIN code serviceability
  IF NOT (v_address.pincode = ANY(v_store.serviceable_pincodes)) THEN
    RAISE EXCEPTION 'Sorry, PIN code % is not serviceable for quick delivery', v_address.pincode;
  END IF;

  -- 5. Validate items array
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cannot place an empty order';
  END IF;

  -- Prepare address snapshot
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

  -- 6. Lock and validate items, calculate totals
  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items) AS (product_id UUID, quantity INT)
  LOOP
    IF v_item.quantity <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero';
    END IF;

    SELECT * INTO v_product FROM public.products
    WHERE id = v_item.product_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product with ID % not found', v_item.product_id;
    END IF;

    IF NOT v_product.is_active THEN
      RAISE EXCEPTION 'Product % is currently not available', v_product.name;
    END IF;

    IF v_product.stock_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for product %. Available: %, Requested: %',
        v_product.name, v_product.stock_quantity, v_item.quantity;
    END IF;

    v_subtotal := v_subtotal + (v_product.selling_price_paise * v_item.quantity);
  END LOOP;

  -- 7. Validate minimum order requirement
  IF v_subtotal < v_store.minimum_order_paise THEN
    RAISE EXCEPTION 'Order subtotal (₹%) is below the minimum required order amount (₹%)',
      (v_subtotal / 100), (v_store.minimum_order_paise / 100);
  END IF;

  -- 8. Compute delivery fee
  IF v_subtotal >= v_store.free_delivery_threshold_paise THEN
    v_delivery_fee := 0;
  ELSE
    v_delivery_fee := v_store.delivery_fee_paise;
  END IF;

  v_total := v_subtotal + v_delivery_fee;

  -- 9. Generate Order Number
  v_date_prefix := to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD');
  v_random_suffix := floor(1000 + random() * 9000)::INT;
  v_order_number := 'MYM-' || v_date_prefix || '-' || v_random_suffix::TEXT;

  -- 10. Insert order record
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
    upi_ref_number,
    order_status,
    is_stock_restored
  ) VALUES (
    v_order_number,
    v_user_id,
    v_address_snapshot,
    v_subtotal,
    v_delivery_fee,
    0,
    v_total,
    v_method,
    'pending',
    CASE WHEN v_method = 'UPI' THEN v_clean_upi_ref ELSE NULL END,
    'placed',
    false
  ) RETURNING id INTO v_order_id;

  -- 11. Insert order items & atomically decrement inventory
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

  -- 12. Return summary
  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'total_paise', v_total,
    'payment_method', v_method,
    'order_status', 'placed'
  );
END;
$$;

-- 4. Admin RPC to verify & mark a UPI payment as paid
CREATE OR REPLACE FUNCTION public.admin_verify_order_payment(
  p_order_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_order public.orders%ROWTYPE;
BEGIN
  v_admin_id := auth.uid();
  IF NOT public.is_admin(v_admin_id) THEN
    RAISE EXCEPTION 'Unauthorized: Admin permission required';
  END IF;

  UPDATE public.orders
  SET payment_status = 'paid',
      updated_at = NOW()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  INSERT INTO public.admin_activity_logs (
    admin_id, action, entity_type, entity_id, details
  ) VALUES (
    v_admin_id,
    'VERIFY_PAYMENT',
    'orders',
    p_order_id::TEXT,
    jsonb_build_object(
      'payment_method', v_order.payment_method,
      'upi_ref_number', v_order.upi_ref_number,
      'total_paise', v_order.total_paise
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'payment_status', v_order.payment_status
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.place_order(UUID, JSONB, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_verify_order_payment(UUID) TO authenticated;
