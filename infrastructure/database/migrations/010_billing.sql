CREATE TABLE billing_subscription (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    provider_subscription_id TEXT UNIQUE,
    plan_key TEXT NOT NULL CHECK (plan_key IN ('pro_monthly', 'pro_annual')),
    status TEXT NOT NULL CHECK (
        status IN (
            'creating',
            'created',
            'authenticated',
            'active',
            'pending',
            'halted',
            'paused',
            'cancelled',
            'completed',
            'expired',
            'failed'
        )
    ),
    current_start TIMESTAMPTZ,
    current_end TIMESTAMPTZ,
    cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
    last_payment_id TEXT,
    provider_updated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT billing_subscription_period_valid
        CHECK (current_end IS NULL OR current_start IS NULL OR current_end >= current_start)
);

CREATE UNIQUE INDEX billing_one_current_subscription_per_user_idx
    ON billing_subscription (user_id)
    WHERE status IN ('creating', 'created', 'authenticated', 'active', 'pending', 'halted', 'paused');

CREATE INDEX billing_subscription_user_created_idx
    ON billing_subscription (user_id, created_at DESC);

CREATE TABLE billing_usage_event (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    feature TEXT NOT NULL CHECK (feature IN ('discoveries', 'drafts')),
    period_start DATE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('reserved', 'consumed')),
    reserved_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT billing_usage_reservation_expiry_valid
        CHECK (
            (status = 'reserved' AND reserved_until IS NOT NULL)
            OR (status = 'consumed' AND reserved_until IS NULL)
        )
);

CREATE INDEX billing_usage_period_idx
    ON billing_usage_event (user_id, feature, period_start, status);

CREATE TABLE razorpay_webhook_event (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE billing_subscription ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_subscription FORCE ROW LEVEL SECURITY;
CREATE POLICY billing_subscription_tenant_policy ON billing_subscription
    USING (
        user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
        OR current_setting('app.is_system', true) = 'true'
    )
    WITH CHECK (
        user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
        OR current_setting('app.is_system', true) = 'true'
    );

ALTER TABLE billing_usage_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing_usage_event FORCE ROW LEVEL SECURITY;
CREATE POLICY billing_usage_event_tenant_policy ON billing_usage_event
    USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

ALTER TABLE razorpay_webhook_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE razorpay_webhook_event FORCE ROW LEVEL SECURITY;
CREATE POLICY razorpay_webhook_event_system_policy ON razorpay_webhook_event
    USING (current_setting('app.is_system', true) = 'true')
    WITH CHECK (current_setting('app.is_system', true) = 'true');
