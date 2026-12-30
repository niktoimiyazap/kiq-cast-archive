ALTER TABLE platform_settings
    ADD COLUMN trusted_applications_enabled BOOLEAN NOT NULL DEFAULT TRUE AFTER registration_enabled;
