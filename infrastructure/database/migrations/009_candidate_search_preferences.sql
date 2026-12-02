ALTER TABLE candidate_profile
    ADD COLUMN target_regions TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN employment_types TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN workplace_types TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN target_job_description TEXT,
    ADD COLUMN github_url TEXT,
    ADD COLUMN linkedin_url TEXT,
    ADD COLUMN portfolio_url TEXT,
    ADD CONSTRAINT candidate_profile_employment_types_check
        CHECK (employment_types <@ ARRAY['full_time', 'part_time', 'contract', 'internship']::TEXT[]),
    ADD CONSTRAINT candidate_profile_workplace_types_check
        CHECK (workplace_types <@ ARRAY['remote', 'hybrid', 'on_site']::TEXT[]),
    ADD CONSTRAINT candidate_profile_target_description_length_check
        CHECK (target_job_description IS NULL OR length(target_job_description) <= 10000);
