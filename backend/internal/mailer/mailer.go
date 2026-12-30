// Package mailer provides email delivery with two implementations:
//   - logMailer  – prints the message to stdout (development)
//   - smtpMailer – sends via SMTP / Postfix (production)
package mailer

import (
	"bytes"
	"fmt"
	"html/template"
	"log"
	"net"
	"net/smtp"
	"time"

	"github.com/kiq_cast/backend/internal/config"
)

// Mailer is the interface for sending emails.
type Mailer interface {
	// SendOTP sends a 6-digit OTP code to the given email address.
	SendOTP(to, code, purpose string) error
}

// New returns the appropriate Mailer implementation based on the app environment.
func New(cfg *config.Config) Mailer {
	if cfg.IsDevelopment() || cfg.ExposeOTPCode {
		// Temporary OTP preview needs no SMTP; codes are still stored by auth service.
		return &logMailer{}
	}
	return &smtpMailer{cfg: cfg}
}

// ---------------------------------------------------------------------------
// logMailer – development only
// ---------------------------------------------------------------------------

type logMailer struct{}

func (m *logMailer) SendOTP(to, code, purpose string) error {
	log.Printf(
		"[MAILER] [%s] OTP for %s  →  %s  (expires in 10 min)",
		time.Now().Format(time.RFC3339), to, code,
	)
	return nil
}

// ---------------------------------------------------------------------------
// smtpMailer – production (Postfix / any SMTP)
// ---------------------------------------------------------------------------

type smtpMailer struct {
	cfg *config.Config
}

const otpEmailTpl = `From: {{.From}}
To: {{.To}}
Subject: Your KiqCast verification code
MIME-Version: 1.0
Content-Type: text/plain; charset=utf-8

Your verification code is: {{.Code}}

This code is valid for 10 minutes.
Do not share it with anyone.
`

func (m *smtpMailer) SendOTP(to, code, purpose string) error {
	tpl, err := template.New("otp").Parse(otpEmailTpl)
	if err != nil {
		return fmt.Errorf("mailer: template parse: %w", err)
	}

	var buf bytes.Buffer
	if err = tpl.Execute(&buf, map[string]string{
		"From": m.cfg.SMTPFrom,
		"To":   to,
		"Code": code,
	}); err != nil {
		return fmt.Errorf("mailer: template execute: %w", err)
	}

	addr := net.JoinHostPort(m.cfg.SMTPHost, fmt.Sprintf("%d", m.cfg.SMTPPort))

	var auth smtp.Auth
	if m.cfg.SMTPUser != "" {
		auth = smtp.PlainAuth("", m.cfg.SMTPUser, m.cfg.SMTPPassword, m.cfg.SMTPHost)
	}

	if err = smtp.SendMail(addr, auth, m.cfg.SMTPFrom, []string{to}, buf.Bytes()); err != nil {
		return fmt.Errorf("mailer: smtp send: %w", err)
	}

	return nil
}
