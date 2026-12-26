alter type public.order_status add value if not exists 'payment_received' after 'confirmed';
