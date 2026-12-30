DELETE FROM otp_codes WHERE purpose = 'password_reset';

ALTER TABLE otp_codes
    MODIFY purpose ENUM('verify_email','login') NOT NULL;
