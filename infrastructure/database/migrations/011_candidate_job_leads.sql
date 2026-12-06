CREATE TABLE candidate_job_lead (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL CHECK (length(source_id) BETWEEN 1 AND 128),
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 500),
    source_url TEXT NOT NULL CHECK (
        length(source_url) BETWEEN 1 AND 2000 AND
        source_url ~ '^https?://[^[:space:]]+$'
    ),
    source_domain TEXT NOT NULL CHECK (length(source_domain) BETWEEN 1 AND 253),
    snippet TEXT NOT NULL CHECK (length(snippet) BETWEEN 1 AND 4000),
    search_query TEXT NOT NULL CHECK (length(search_query) BETWEEN 1 AND 500),
    captured_at TIMESTAMPTZ NOT NULL,
    relevance_score INTEGER NOT NULL CHECK (relevance_score BETWEEN 0 AND 100),
    match_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'saved', 'dismissed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, source_id)
);

CREATE INDEX candidate_job_lead_user_status_updated_idx
    ON candidate_job_lead (user_id, status, updated_at DESC);

ALTER TABLE candidate_job_lead ENABLE ROW LEVEL SECURITY;
ALTER TABLE candidate_job_lead FORCE ROW LEVEL SECURITY;
CREATE POLICY candidate_job_lead_tenant_policy ON candidate_job_lead
    USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);
