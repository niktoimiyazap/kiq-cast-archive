ALTER TABLE otp_codes
    MODIFY purpose ENUM('verify_email','login','password_reset') NOT NULL;
