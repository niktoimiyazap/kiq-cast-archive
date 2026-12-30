import { Camera, Check, ChevronLeft, Eye, EyeOff, LoaderCircle, MailCheck } from 'lucide-react';
import {
  useEffect,
  useCallback,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type FormEventHandler,
} from 'react';
import { kiqApi } from '../../api/kiqApi';
import { ActionSheet } from './ActionSheet';
import { AvatarUploadMatrix } from './AvatarUploadMatrix';
import { Modal } from './Modal';
import { useToast } from './ToastContext';

export type AuthMode = 'login' | 'register';
type LoginStage = 'credentials' | 'verify' | 'reset-request' | 'reset-confirm' | 'reset-success';
type RegistrationStage = 'credentials' | 'preparing' | 'verify' | 'verifying' | 'completing' | 'profile' | 'setting-up';

type AuthModalProps = {
  mode: AuthMode;
  open: boolean;
  onClose: () => void;
  onModeChange: (mode: AuthMode) => void;
  onAuthenticated: (profile: { nickname: string; avatar?: string | null }) => void;
};

const mobileQuery = '(max-width: 800px), (hover: none) and (pointer: coarse)';

const useMobileSheet = () => {
  const [mobile, setMobile] = useState(() => window.matchMedia(mobileQuery).matches);

  useEffect(() => {
    const media = window.matchMedia(mobileQuery);
    const update = () => setMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return mobile;
};

type PasswordFieldProps = {
  autoComplete: string;
  label: string;
  name: string;
  onInput?: FormEventHandler<HTMLInputElement>;
  placeholder: string;
};

const validateNewPassword = (password: string) => {
  if (password.length < 8) return 'Пароль должен быть не короче 8 символов';
  if (!/\p{Lu}/u.test(password)) return 'Добавьте хотя бы одну заглавную букву';
  if (!/\p{Ll}/u.test(password)) return 'Добавьте хотя бы одну строчную букву';
  if (!/\p{N}/u.test(password)) return 'Добавьте хотя бы одну цифру';
  return '';
};

const PasswordField = ({ autoComplete, label, name, onInput, placeholder }: PasswordFieldProps) => {
  const [visible, setVisible] = useState(false);

  return (
    <label className="auth-modal__field">
      <span>{label}</span>
      <span className="auth-modal__input-wrap">
        <input
          type={visible ? 'text' : 'password'}
          name={name}
          placeholder={placeholder}
          autoComplete={autoComplete}
          minLength={8}
          onInput={(event) => {
            event.currentTarget.setCustomValidity('');
            onInput?.(event);
          }}
          required
        />
        <button
          className="auth-modal__password-toggle"
          type="button"
          aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </span>
    </label>
  );
};

export const AuthModal = ({ mode, open, onClose, onModeChange, onAuthenticated }: AuthModalProps) => {
  const mobile = useMobileSheet();
  const { showToast } = useToast();
  const [loginStage, setLoginStage] = useState<LoginStage>('credentials');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [registrationStage, setRegistrationStage] = useState<RegistrationStage>('credentials');
  const [registrationEmail, setRegistrationEmail] = useState('');
  const [preparationMessage, setPreparationMessage] = useState('Подождите, мы готовим ваш аккаунт…');
  const [verificationCode, setVerificationCode] = useState('');
  const [resendSeconds, setResendSeconds] = useState(30);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [setupMessage, setSetupMessage] = useState('Сохраняем профиль…');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const transitionRegistrationStage = useCallback((nextStage: RegistrationStage) => {
    const update = () => setRegistrationStage(nextStage);
    const transitionDocument = document as Document & {
      startViewTransition?: (callback: () => void) => void;
    };

    if (
      !transitionDocument.startViewTransition
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      update();
      return;
    }

    try {
      transitionDocument.startViewTransition(update);
    } catch {
      update();
    }
  }, []);

  const resetRegistration = useCallback(() => {
    setRegistrationStage('credentials');
    setRegistrationEmail('');
    setPreparationMessage('Подождите, мы готовим ваш аккаунт…');
    setVerificationCode('');
    setResendSeconds(30);
    setAvatarFile(null);
    setAvatarUrl(null);
    setSetupMessage('Сохраняем профиль…');
  }, []);

  const resetLogin = useCallback(() => {
    setLoginStage('credentials');
    setLoginEmail('');
    setLoginCode('');
    setResetCode('');
    setLoginBusy(false);
    setAuthError('');
  }, []);

  const handleClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      resetRegistration();
      resetLogin();
      setClosing(false);
      onClose();
    }, 320);
  }, [closing, onClose, resetLogin, resetRegistration]);

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
  }, []);

  useEffect(() => {
    if (registrationStage !== 'verify' || resendSeconds <= 0) return;
    const timer = window.setInterval(() => setResendSeconds((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [registrationStage, resendSeconds]);

  useEffect(() => {
    if (registrationStage !== 'completing') return;
    const timer = window.setTimeout(() => transitionRegistrationStage('profile'), 450);
    return () => window.clearTimeout(timer);
  }, [registrationStage, transitionRegistrationStage]);

  const selectMode = (nextMode: AuthMode) => {
    resetRegistration();
    resetLogin();
    onModeChange(nextMode);
  };

  const selectAvatar = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setAuthError('Аватар не должен превышать 10 МБ');
      return;
    }

    setAuthError('');
    setAvatarFile(file);
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      setAvatarUrl(typeof reader.result === 'string' ? reader.result : null);
    });
    reader.readAsDataURL(file);
  };

  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;

    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    setLoginBusy(true);
    setAuthError('');
    try {
      const response = await kiqApi.login(email, password);
      setLoginEmail(email);
      setLoginStage('verify');
      if (response.code) showToast(`Код для входа: ${response.code}`, { copyText: response.code });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Не удалось войти');
    } finally {
      setLoginBusy(false);
    }
  };

  const submitPasswordResetRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;

    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    setLoginBusy(true);
    setAuthError('');
    try {
      await kiqApi.requestPasswordReset(email);
      setLoginEmail(email);
      setResetCode('');
      setLoginStage('reset-confirm');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Не удалось отправить код');
    } finally {
      setLoginBusy(false);
    }
  };

  const submitPasswordResetConfirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    const repeatedPassword = String(data.get('repeatedPassword') ?? '');
    const passwordInput = event.currentTarget.elements.namedItem('password') as HTMLInputElement;
    const repeatedPasswordInput = event.currentTarget.elements.namedItem('repeatedPassword') as HTMLInputElement;

    passwordInput.setCustomValidity(validateNewPassword(password));
    repeatedPasswordInput.setCustomValidity(password === repeatedPassword ? '' : 'Пароли не совпадают');
    if (!event.currentTarget.reportValidity()) return;

    setLoginBusy(true);
    setAuthError('');
    try {
      await kiqApi.confirmPasswordReset(loginEmail, resetCode, password);
      setLoginStage('reset-success');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Не удалось изменить пароль');
    } finally {
      setLoginBusy(false);
    }
  };

  const returnToLogin = () => {
    setLoginCode('');
    setResetCode('');
    setAuthError('');
    setLoginStage('credentials');
  };

  const submitLoginVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    setLoginBusy(true);
    setAuthError('');
    try {
      await kiqApi.verifyLoginOTP(loginEmail, loginCode);
      const profile = await kiqApi.me();
      onAuthenticated({
        nickname: profile.username || profile.display_name || profile.email.split('@')[0],
        avatar: profile.avatar_url || null,
      });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Не удалось подтвердить код');
    } finally {
      setLoginBusy(false);
    }
  };

  const submitRegistrationDetails = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    const repeatedPassword = String(data.get('repeatedPassword') ?? '');
    const passwordInput = event.currentTarget.elements.namedItem('password') as HTMLInputElement;
    const repeatedPasswordInput = event.currentTarget.elements.namedItem('repeatedPassword') as HTMLInputElement;

    passwordInput.setCustomValidity(validateNewPassword(password));
    repeatedPasswordInput.setCustomValidity(password === repeatedPassword ? '' : 'Пароли не совпадают');
    if (!event.currentTarget.reportValidity()) return;
    const email = String(data.get('email') ?? '').trim();
    setRegistrationEmail(email);
    setPreparationMessage('Подождите, мы готовим ваш аккаунт…');
    setAuthError('');
    transitionRegistrationStage('preparing');
    try {
      const response = await kiqApi.register(email, password);
      transitionRegistrationStage('verify');
      if (response.code) showToast(`Код регистрации: ${response.code}`, { copyText: response.code });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Не удалось создать аккаунт');
      transitionRegistrationStage('credentials');
    }
  };

  const submitVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;

    setAuthError('');
    setRegistrationStage('verifying');
    try {
      await kiqApi.verifyEmail(registrationEmail, verificationCode);
      setRegistrationStage('completing');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Не удалось подтвердить код');
      setRegistrationStage('verify');
    }
  };

  const submitProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;

    const data = new FormData(event.currentTarget);
    const nickname = String(data.get('nickname') ?? '').trim();
    setAuthError('');
    setSetupMessage(avatarFile ? 'Оптимизируем аватар…' : 'Сохраняем профиль…');
    setRegistrationStage('setting-up');

    try {
      let uploadedAvatarUrl = '';
      if (avatarFile) {
        setAvatarUploading(true);
        try {
          const uploaded = await kiqApi.uploadAvatar(avatarFile);
          uploadedAvatarUrl = uploaded.url;
        } finally {
          setAvatarUploading(false);
        }
        setSetupMessage('Сохраняем профиль…');
      }

      const profile = await kiqApi.updateProfile({
        username: nickname,
        display_name: nickname,
        ...(uploadedAvatarUrl ? { avatar_url: uploadedAvatarUrl } : {}),
      });
      setSetupMessage('Почти готово…');
      onAuthenticated({ nickname: profile.username || nickname, avatar: profile.avatar_url || null });
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Не удалось настроить аккаунт');
      setRegistrationStage('profile');
    }
  };

  const returnToCredentials = () => {
    setVerificationCode('');
    transitionRegistrationStage('credentials');
  };

  const progressByStage: Record<RegistrationStage, number> = {
    credentials: 18,
    preparing: 42,
    verify: 50,
    verifying: 68,
    completing: 72,
    profile: 88,
    'setting-up': 96,
  };
  const progressPercent = progressByStage[registrationStage];

  const registrationProgress = (
    <div
      className="auth-modal__progress"
      role="progressbar"
      aria-label="Прогресс регистрации"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progressPercent}
    >
      <span
        className={`auth-modal__progress-fill auth-modal__progress-fill--${registrationStage}`}
        style={{ width: `${progressPercent}%` }}
      />
    </div>
  );

  const title = mode === 'login'
    ? (loginStage.startsWith('reset-') ? 'Сброс пароля' : 'Войти в KIQ Cast')
    : 'Регистрация';
  const content = (
    <div className="auth-modal__body">
        <div className="auth-modal__intro">
          <img src="/assets/mobile/kiq-logo.svg" alt="" />
          <p>{mode === 'login' ? 'Продолжайте смотреть и слушать с того места, где остановились.' : 'Создайте профиль, чтобы сохранять любимое и подписываться на авторов.'}</p>
        </div>

        <div className="auth-modal__card">
          {mode === 'register' && (
            <div className={`auth-modal__progress-shell${registrationStage === 'profile' ? ' auth-modal__step-header' : ''}`}>
              {registrationStage === 'profile' && !mobile && (
                <button type="button" aria-label="Вернуться к первому шагу" onClick={returnToCredentials}>
                  <ChevronLeft aria-hidden="true" />
                </button>
              )}
              {registrationProgress}
            </div>
          )}

          {authError && <div className="auth-modal__error" role="alert">{authError}</div>}

          {mode === 'login' && loginStage === 'credentials' && (
            <form className="auth-modal__form" onSubmit={submitLogin}>
              <label className="auth-modal__field">
                <span>Почта</span>
                <input
                  type="email"
                  name="email"
                  value={loginEmail}
                  placeholder="name@example.com"
                  autoComplete="email"
                  onChange={(event) => setLoginEmail(event.target.value)}
                  required
                />
              </label>
              <PasswordField label="Пароль" name="password" placeholder="Введите пароль" autoComplete="current-password" />
              <button
                className="auth-modal__forgot"
                type="button"
                onClick={() => {
                  setAuthError('');
                  setLoginStage('reset-request');
                }}
              >
                Забыли пароль?
              </button>
              <button className="auth-modal__submit auth-modal__submit--loading" type="submit" disabled={loginBusy} aria-busy={loginBusy}>
                {loginBusy && <LoaderCircle aria-hidden="true" />}
                <span>{loginBusy ? 'Проверяем…' : 'Войти'}</span>
              </button>
            </form>
          )}

          {mode === 'login' && loginStage === 'reset-request' && (
            <form className="auth-modal__form auth-modal__stage auth-modal__verify" onSubmit={submitPasswordResetRequest}>
              <MailCheck className="auth-modal__status-icon" aria-hidden="true" />
              <div className="auth-modal__status-copy">
                <h3>Сбросим пароль</h3>
                <p>Укажите почту аккаунта — отправим код подтверждения.</p>
              </div>
              <label className="auth-modal__field">
                <span>Почта</span>
                <input
                  type="email"
                  name="email"
                  value={loginEmail}
                  placeholder="name@example.com"
                  autoComplete="email"
                  disabled={loginBusy}
                  onChange={(event) => setLoginEmail(event.target.value)}
                  required
                />
              </label>
              <button className="auth-modal__submit auth-modal__submit--loading" type="submit" disabled={loginBusy} aria-busy={loginBusy}>
                {loginBusy && <LoaderCircle aria-hidden="true" />}
                <span>{loginBusy ? 'Отправляем…' : 'Получить код'}</span>
              </button>
              <button className="auth-modal__resend" type="button" onClick={returnToLogin} disabled={loginBusy}>
                Назад ко входу
              </button>
            </form>
          )}

          {mode === 'login' && loginStage === 'reset-confirm' && (
            <form className="auth-modal__form auth-modal__stage auth-modal__verify" onSubmit={submitPasswordResetConfirm}>
              <MailCheck className="auth-modal__status-icon" aria-hidden="true" />
              <div className="auth-modal__status-copy">
                <h3>Введите код</h3>
                <p>6 цифр отправлены на <strong>{loginEmail}</strong></p>
              </div>
              <label className="auth-modal__field">
                <span>Код подтверждения</span>
                <input
                  type="text"
                  value={resetCode}
                  placeholder="Введите 6 цифр"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  disabled={loginBusy}
                  onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
              </label>
              <PasswordField label="Новый пароль" name="password" placeholder="Не менее 8 символов" autoComplete="new-password" />
              <p className="auth-modal__password-hint">8+ символов, заглавная и строчная буквы, цифра</p>
              <PasswordField
                label="Повторите пароль"
                name="repeatedPassword"
                placeholder="Введите пароль ещё раз"
                autoComplete="new-password"
                onInput={(event) => event.currentTarget.setCustomValidity('')}
              />
              <button className="auth-modal__submit auth-modal__submit--loading" type="submit" disabled={loginBusy} aria-busy={loginBusy}>
                {loginBusy && <LoaderCircle aria-hidden="true" />}
                <span>{loginBusy ? 'Сохраняем…' : 'Изменить пароль'}</span>
              </button>
              <button
                className="auth-modal__resend"
                type="button"
                disabled={loginBusy}
                onClick={() => {
                  setLoginBusy(true);
                  setAuthError('');
                  void kiqApi.requestPasswordReset(loginEmail)
                    .catch((error) => setAuthError(error instanceof Error ? error.message : 'Не удалось отправить код'))
                    .finally(() => setLoginBusy(false));
                }}
              >
                Отправить код ещё раз
              </button>
            </form>
          )}

          {mode === 'login' && loginStage === 'reset-success' && (
            <div className="auth-modal__form auth-modal__stage auth-modal__status" aria-live="polite">
              <span className="auth-modal__success-icon"><Check aria-hidden="true" /></span>
              <h3>Пароль изменён</h3>
              <p>Теперь можно войти с новым паролем.</p>
              <button className="auth-modal__submit" type="button" onClick={returnToLogin}>Войти</button>
            </div>
          )}

          {mode === 'login' && loginStage === 'verify' && (
            <form className="auth-modal__form auth-modal__stage auth-modal__verify" onSubmit={submitLoginVerification}>
              <MailCheck className="auth-modal__status-icon" aria-hidden="true" />
              <div className="auth-modal__status-copy">
                <h3>Код для входа</h3>
                <p>Мы отправили 6 цифр на <strong>{loginEmail}</strong></p>
              </div>
              <label className="auth-modal__field">
                <span>Код подтверждения</span>
                <input
                  type="text"
                  value={loginCode}
                  placeholder="Введите 6 цифр"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  disabled={loginBusy}
                  onChange={(event) => setLoginCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
              </label>
              <button className="auth-modal__submit auth-modal__submit--loading" type="submit" disabled={loginBusy} aria-busy={loginBusy}>
                {loginBusy && <LoaderCircle aria-hidden="true" />}
                <span>{loginBusy ? 'Проверяем код…' : 'Подтвердить'}</span>
              </button>
              <button className="auth-modal__resend" type="button" onClick={() => setLoginStage('credentials')} disabled={loginBusy}>
                Ввести другую почту
              </button>
            </form>
          )}

          {mode === 'register' && registrationStage === 'credentials' && (
            <form className="auth-modal__form auth-modal__stage" onSubmit={submitRegistrationDetails}>
              <p className="auth-modal__step-label">Шаг 1 из 2 · Данные для входа</p>
              <label className="auth-modal__field">
                <span>Почта</span>
                <input type="email" name="email" placeholder="name@example.com" autoComplete="email" required />
              </label>
              <PasswordField label="Пароль" name="password" placeholder="Не менее 8 символов" autoComplete="new-password" />
              <p className="auth-modal__password-hint">8+ символов, заглавная и строчная буквы, цифра</p>
              <PasswordField
                label="Повторите пароль"
                name="repeatedPassword"
                placeholder="Введите пароль ещё раз"
                autoComplete="new-password"
                onInput={(event) => event.currentTarget.setCustomValidity('')}
              />
              <button className="auth-modal__submit" type="submit">Продолжить</button>
            </form>
          )}

          {mode === 'register' && registrationStage === 'preparing' && (
            <div className="auth-modal__form auth-modal__stage auth-modal__status" aria-live="polite">
              <LoaderCircle className="auth-modal__spinner" aria-hidden="true" />
              <h3>Подготовка аккаунта</h3>
              <p key={preparationMessage}>{preparationMessage}</p>
            </div>
          )}

          {mode === 'register' && (registrationStage === 'verify' || registrationStage === 'verifying') && (
            <form className="auth-modal__form auth-modal__stage auth-modal__verify" onSubmit={submitVerification}>
              <MailCheck className="auth-modal__status-icon" aria-hidden="true" />
              <div className="auth-modal__status-copy">
                <h3>Подтвердите почту</h3>
                <p>Мы отправили код на <strong>{registrationEmail}</strong></p>
              </div>
              <label className="auth-modal__field">
                <span>Код подтверждения</span>
                <input
                  type="text"
                  name="verificationCode"
                  value={verificationCode}
                  placeholder="Введите 6 цифр"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  disabled={registrationStage === 'verifying'}
                  onChange={(event) => {
                    event.currentTarget.setCustomValidity('');
                    setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                  }}
                  required
                />
              </label>
              <button
                className="auth-modal__submit auth-modal__submit--loading"
                type="submit"
                disabled={registrationStage === 'verifying'}
                aria-busy={registrationStage === 'verifying'}
              >
                {registrationStage === 'verifying' && <LoaderCircle aria-hidden="true" />}
                <span>{registrationStage === 'verifying' ? 'Проверяем код…' : 'Подтвердить'}</span>
              </button>
              <button
                className="auth-modal__resend"
                type="button"
                disabled={resendSeconds > 0 || registrationStage === 'verifying'}
                onClick={() => {
                  setAuthError('');
                  void kiqApi.resendVerification(registrationEmail)
                    .then((response) => {
                      setResendSeconds(30);
                      if (response.code) showToast(`Код регистрации: ${response.code}`, { copyText: response.code });
                    })
                    .catch((error) => setAuthError(error instanceof Error ? error.message : 'Не удалось отправить код'));
                }}
              >
                {resendSeconds > 0 ? `Отправить ещё раз через ${resendSeconds} с` : 'Отправить код ещё раз'}
              </button>
            </form>
          )}

          {mode === 'register' && registrationStage === 'completing' && (
            <div className="auth-modal__form auth-modal__stage auth-modal__status" aria-live="polite">
              <span className="auth-modal__success-icon"><Check aria-hidden="true" /></span>
              <h3>Почта подтверждена</h3>
              <p>Переходим к настройке профиля…</p>
            </div>
          )}

          {mode === 'register' && registrationStage === 'profile' && (
            <form className="auth-modal__form auth-modal__form--profile auth-modal__stage" onSubmit={submitProfile}>
              <p className="auth-modal__step-label">Шаг 2 из 2 · Профиль</p>
              <label className="auth-modal__avatar">
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectAvatar} />
                <span className="auth-modal__avatar-preview">
                  {avatarUrl ? <><img src={avatarUrl} alt="Выбранный аватар" /><AvatarUploadMatrix key={avatarUrl} active /></> : <Camera aria-hidden="true" />}
                </span>
                <span>{avatarUrl ? 'Изменить аватар' : 'Добавить аватар'}</span>
                <small>PNG, JPG или WebP</small>
              </label>
              <label className="auth-modal__field">
                <span>Никнейм</span>
                <span className="auth-modal__input-wrap auth-modal__input-wrap--nickname">
                  <span aria-hidden="true">@</span>
                  <input type="text" name="nickname" placeholder="nickname" autoComplete="username" pattern="[A-Za-z0-9_]{3,24}" required />
                </span>
                <small>От 3 до 24 символов: латиница, цифры и _</small>
              </label>
              <button className="auth-modal__submit" type="submit">Создать аккаунт</button>
            </form>
          )}

          {mode === 'register' && registrationStage === 'setting-up' && (
            <div className="auth-modal__form auth-modal__stage auth-modal__status" aria-live="polite">
              {avatarUrl ? (
                <span className="auth-modal__avatar-preview" style={{ position: 'relative' }}>
                  <img src={avatarUrl} alt="Выбранный аватар" />
                  <AvatarUploadMatrix active={avatarUploading} />
                </span>
              ) : <LoaderCircle className="auth-modal__spinner" aria-hidden="true" />}
              <h3>Настраиваем вам аккаунт</h3>
              <p>{setupMessage}</p>
              <small className="auth-modal__setup-note">Аватар сохраняется в нескольких размерах, чтобы страницы загружались быстрее.</small>
            </div>
          )}

          {((mode === 'login' && (loginStage === 'credentials' || loginStage === 'verify')) || (
            registrationStage !== 'preparing'
            && registrationStage !== 'verifying'
            && registrationStage !== 'completing'
            && registrationStage !== 'setting-up'
          )) && (
            <p className="auth-modal__switch">
              {mode === 'login' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}
              <button type="button" onClick={() => selectMode(mode === 'login' ? 'register' : 'login')}>
                {mode === 'login' ? 'Зарегистрироваться' : 'Войти'}
              </button>
            </p>
          )}
        </div>
      </div>
  );

  if (mobile) {
    return (
      <ActionSheet
        className="auth-sheet"
        open={open}
        title={title}
        onBack={
          mode === 'login' && loginStage !== 'credentials'
            ? returnToLogin
            : mode === 'register' && (registrationStage === 'verify' || registrationStage === 'profile')
              ? returnToCredentials
              : undefined
        }
        onClose={onClose}
        onClosed={() => {
          resetRegistration();
          resetLogin();
        }}
      >
        {content}
      </ActionSheet>
    );
  }

  return (
    <Modal
      className={`auth-modal${closing ? ' is-closing' : ''}`}
      open={open}
      title={title}
      onClose={handleClose}
    >
      {content}
    </Modal>
  );
};
