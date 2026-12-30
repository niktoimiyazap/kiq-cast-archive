import { useEffect, useState } from 'react';

import { useLocation, useNavigate } from 'react-router-dom';
import {
  kiqApi,
  type MeProfile,
  type TrustedAuthorApplication,
  type VideoItem,
} from '../api/kiqApi';
import {
  StudioAuthorGate,
  type StudioAuthorStatus,
  type TrustedAuthorRouteStep,
} from '../components/studio/StudioAuthorGate';
import { TrustedBadge } from '../components/common/TrustedBadge';

const partnerRoutes: Record<TrustedAuthorRouteStep, string> = {
  intro: '/partners',
  terms: '/partners/terms',
  application: '/partners',
  'trusted-code': '/partners/code',
};

const routeStepFromPath = (pathname: string): TrustedAuthorRouteStep => {
  if (pathname === '/partners/terms') return 'terms';
  if (pathname === '/partners/code') return 'trusted-code';
  return 'application';
};

const PartnersSkeleton = () => (
  <div className="partners-skeleton" aria-label="Загрузка заявки" role="status">
    <div className="partners-skeleton__back" />
    <div className="partners-skeleton__mark" />
    <div className="partners-skeleton__title" />
    <div className="partners-skeleton__line partners-skeleton__line--wide" />
    <div className="partners-skeleton__line" />
    <div className="partners-skeleton__field" />
    <div className="partners-skeleton__video" />
    <div className="partners-skeleton__video" />
    <div className="partners-skeleton__check" />
    <div className="partners-skeleton__check" />
    <div className="partners-skeleton__submit" />
    <div className="partners-skeleton__code-link" />
  </div>
);

type TermsProps = {
  pending: boolean;
  onApply: () => void;
  onCode: () => void;
};

const PartnersTerms = ({ pending, onApply, onCode }: TermsProps) => (
  <div className="partners-terms-page">
    <header className="partners-terms-page__intro">
      <h1>Условия программы</h1>
      <p>
        Основные требования к авторам, которые хотят получить статус Доверенного Автора KIQ Cast.
      </p>
      <p><a href="/legal/kiq-cast-trusted-author-rules-2026-10-20.pdf" target="_blank" rel="noopener noreferrer">Полные правила для Доверенных Авторов (PDF)</a></p>
      <p><a href="/legal/kiq-cast-author-rules-2026-10-20.pdf" target="_blank" rel="noopener noreferrer">Общие правила для Авторов (PDF)</a></p>
    </header>

    <div className="partners-terms-page__layout">
      <aside className="partners-terms-page__aside">
        <strong>Условия</strong>
        <a href="#partners-term-time">Две недели на KIQ Cast</a>
        <a href="#partners-term-rules">Правила и права</a>
        <a href="#partners-term-social">Другие площадки</a>
        <a href="#partners-term-quality">Качество контента</a>
        <a href="#partners-term-frequency">Частота публикаций</a>
        <a href="#partners-term-videos">Два видео для проверки</a>
        <a href="#partners-term-duration">Срок действия статуса</a>
        <a href="#partners-term-review">Рассмотрение заявки</a>
      </aside>

      <div className="partners-terms-page__sections">
        <section id="partners-term-time">
          <h2>Не менее двух недель на KIQ Cast</h2>
          <div className="partners-terms-page__body">
            <p>
              Аккаунту автора должно быть не меньше 14 дней. За это время канал должен быть оформлен,
              а на нём должно быть достаточно информации или публикаций, чтобы понять направление автора.
            </p>
            <p>
              Просто зарегистрировать аккаунт и подождать две недели недостаточно, если канал остаётся полностью пустым.
            </p>
          </div>
        </section>

        <section id="partners-term-rules">
          <h2>Правила и права на контент</h2>
          <div className="partners-terms-page__body">
            <p>
              Контент автора должен соответствовать правилам KIQ Cast. При рассмотрении мы смотрим на канал в целом,
              а не только на последний ролик. Единичная старая ошибка не обязательно означает отказ,
              но систематические нарушения или попытки обходить ограничения будут учитываться.
            </p>
            <ul>
              <li>У автора должны быть права на публикуемые видео, музыку, изображения и другие материалы.</li>
              <li>Для использования чужих материалов необходимо законное основание. Указание источника или переработка материала сами по себе не заменяют разрешения правообладателя.</li>
              <li>Систематические нарушения, повторные перезаливы запрещённого материала и попытки обходить ограничения несовместимы с доверенным статусом.</li>
              <li>Доверенный статус не отменяет правила: нарушающий их материал всё равно может быть ограничен или удалён.</li>
            </ul>
          </div>
        </section>

        <section id="partners-term-social">
          <h2>Присутствие на других площадках</h2>
          <div className="partners-terms-page__body">
            <p>
              У автора или проекта должно быть несколько публичных внешних страниц: например, социальные сети,
              видеоплатформы, сайт, портфолио или публичное сообщество. Они нужны не ради количества,
              а чтобы можно было подтвердить, что автор действительно ведёт свою деятельность за пределами KIQ Cast.
            </p>
            <p>
              Большая аудитория не обязательна. Важно, чтобы страницы были настоящими, не пустыми, имели историю публикаций
              и позволяли связать их с тем же автором или проектом. Можно работать под псевдонимом —
              настоящее имя раскрывать не требуется.
            </p>
            <p>
              Свежесозданные пустые аккаунты «для галочки», страницы без публикаций и закрытые профили,
              которые команда не может проверить, могут не учитываться как подтверждение.
            </p>
          </div>
        </section>

        <section id="partners-term-quality">
          <h2>Среднее или высокое качество производства</h2>
          <div className="partners-terms-page__body">
            <p>
              Профессиональная камера, студия или большая команда не нужны. Контент может быть снят на телефон
              и иметь простой монтаж — важен нормальный итоговый результат и ощущение законченной авторской работы.
            </p>
            <p>
              Мы обращаем внимание на изображение, разборчивость звука и речи, монтаж, оформление и подачу.
              Требования зависят от формата: подкаст, игровой ролик, разговорное видео и короткий вертикальный ролик
              не обязаны выглядеть одинаково и оцениваются в контексте своего формата.
            </p>
            <p>
              Небольшие технические огрехи допустимы и сами по себе не являются причиной отказа.
              Но постоянно перегруженный или неразборчивый звук, серьёзно повреждённое видео,
              отсутствие какой-либо обработки там, где она очевидно нужна, или поток необработанных перезаливов
              могут говорить о недостаточном уровне производства.
            </p>
          </div>
        </section>

        <section id="partners-term-frequency">
          <h2>Обязательного графика нет</h2>
          <div className="partners-terms-page__body">
            <p>
              KIQ Cast не устанавливает минимальное количество публикаций в неделю или месяц.
              Автор сам решает, как часто выпускать контент, и может делать большие паузы между роликами.
            </p>
            <p>
              При этом канал не должен быть настолько пустым, чтобы по нему невозможно было оценить работу автора.
            </p>
          </div>
        </section>

        <section id="partners-term-videos">
          <h2>Два видео для проверки</h2>
          <div className="partners-terms-page__body">
            <p>
              При подаче заявки нужно выбрать два уже загруженных видео со своего канала. Эти ролики станут основной выборкой,
              которую модерация посмотрит перед решением о выдаче доверенного статуса.
            </p>
            <p>
              Лучше выбирать видео, которые нормально показывают ваш обычный формат, качество и подачу. Не нужно специально
              делать отдельные «тестовые» ролики для заявки — нам важнее увидеть реальный контент, который вы обычно выпускаете.
            </p>
            <p>
              Оба видео должны оставаться доступными для проверки до завершения рассмотрения заявки. Сам выбор двух роликов
              не ограничивает модерацию: при необходимости команда также может посмотреть другие публикации канала.
            </p>
          </div>
        </section>

        <section id="partners-term-duration">
          <h2>Статус действует 6 месяцев</h2>
          <div className="partners-terms-page__body">
            <p>
              Доверенный статус выдаётся на 6 месяцев с момента его получения — через одобренную заявку
              или через выданный KIQ Cast код.
            </p>
            <p>
              По окончании этого срока статус не считается бессрочным: для его продолжения автору потребуется
              повторное подтверждение по актуальным условиям программы. Это позволяет учитывать изменения канала,
              качества контента и соблюдения правил со временем.
            </p>
            <p>
              Статус может быть снят и раньше окончания шести месяцев при серьёзных или повторяющихся нарушениях
              либо если выяснится, что при получении статуса была указана недостоверная информация.
            </p>
          </div>
        </section>

        <section id="partners-term-review">
          <h2>Как принимается решение</h2>
          <div className="partners-terms-page__body">
            <p>
              Заявки рассматриваются вручную. Мы учитываем срок существования и историю аккаунта, опубликованный контент,
              внешние площадки, качество производства и соблюдение правил. Решение принимается по совокупности факторов,
              а не по одному отдельному признаку.
            </p>
            <p>
              Соответствие базовым требованиям не гарантирует автоматическое одобрение. Если для проверки не хватает информации,
              внешние страницы недоступны или невозможно уверенно связать их с автором, заявка также может быть отклонена.
            </p>
            <p>
              Если заявка отклонена, её можно подать снова после устранения причин отказа.
              Пока предыдущая заявка находится на рассмотрении, отправить ещё одну нельзя.
            </p>
          </div>
        </section>
      </div>
    </div>

    <footer className="partners-terms-page__footer">
      <div>
        <strong>Соответствуете требованиям?</strong>
        <span>
          {pending
            ? 'Ваша заявка уже находится на рассмотрении.'
            : 'Можно отправить заявку на проверку.'}
        </span>
      </div>
      <div>
        <button className="partners-button partners-button--primary" type="button" onClick={onApply}>
          {pending ? 'Открыть заявку' : 'Подать заявку'}
        </button>
        <button className="partners-button partners-button--quiet" type="button" onClick={onCode}>
          Ввести код
        </button>
        <a className="partners-button partners-button--quiet" href="/appeals">Обратиться в администрацию</a>
      </div>
    </footer>
  </div>
);

export const PartnersPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const routeStep = routeStepFromPath(location.pathname);

  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [application, setApplication] = useState<TrustedAuthorApplication | null>(null);
  const [reviewVideos, setReviewVideos] = useState<VideoItem[]>([]);
  const [applicationsEnabled, setApplicationsEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError('');

      try {
        const restored = await kiqApi.restoreSession();
        if (!restored?.username) {
          navigate('/login', { replace: true });
          return;
        }

        const [applicationResult, videosResult, platformSettings] = await Promise.all([
          kiqApi.getTrustedAuthorApplication().catch(() => ({ application: null })),
          kiqApi.getMyVideos().catch(() => [] as VideoItem[]),
          kiqApi.getPlatformSettings(),
        ]);

        if (!active) return;
        setProfile(restored);
        setApplication(applicationResult.application);
        setReviewVideos(videosResult);
        setApplicationsEnabled(platformSettings.trusted_applications_enabled);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Не удалось загрузить KIQ Cast Partners');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [navigate]);

  useEffect(() => {
    if (location.pathname === '/partners/apply') {
      navigate('/partners', { replace: true });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (!profile || profile.author_status !== 'trusted') return;
    if (routeStep === 'application' || routeStep === 'trusted-code') {
      navigate('/partners', { replace: true });
    }
  }, [navigate, profile, routeStep]);

  const goToStep = (step: TrustedAuthorRouteStep) => {
    const path = partnerRoutes[step];
    if (location.pathname === path) return;
    navigate(path);
  };

  const resolveAuthorStatus = async (status: StudioAuthorStatus, code?: string) => {
    if (status !== 'trusted') return;

    await kiqApi.redeemTrustedAuthorCode(code ?? '');
    const nextProfile = await kiqApi.me();
    setProfile(nextProfile);
    setApplication(null);
    navigate('/partners', { replace: true });
  };

  const submitApplication = async (payload: {
    about: string;
    original_content: boolean;
    agrees_rules: boolean;
    video_ids: [number, number];
  }) => {
    const item = await kiqApi.createTrustedAuthorApplication(payload);
    setApplication(item);
    return item;
  };

  const trusted = profile?.author_status === 'trusted';
  const pending = application?.status === 'pending';

  return (
    <div className="partners-shell">
      <div className="partners-chrome">
        <button className="partners-brand" type="button" onClick={() => goToStep('intro')}>
          <img src="/assets/brand/kiq-cast-wordmark.svg" alt="KIQ Cast" />
        </button>
        <button className="partners-exit" type="button" onClick={() => navigate('/studio')}>
          В Студию
        </button>
      </div>

      <main className="partners-content">
        {loading ? (
          <PartnersSkeleton />
        ) : error ? (
          <section className="partners-error">
            <h1>Не удалось открыть Partners</h1>
            <p>{error}</p>
            <button type="button" onClick={() => window.location.reload()}>Повторить</button>
          </section>
        ) : trusted && routeStep === 'application' ? (
          <section className="partners-trusted-home">
            <div className="partners-trusted-home__mark" aria-hidden="true">
              <TrustedBadge size={34} />
            </div>
            <h1>Статус Доверенного Автора активен</h1>
            {profile?.trusted_until && <p>Действует до {new Date(profile.trusted_until).toLocaleDateString('ru-RU')}.</p>}
            <p>
              Новые публичные видео публикуются без ожидания премодерации,
              а рядом с каналом отображается отметка доверенного автора.
            </p>
            {application?.status === 'approved' && (
              <div className="partners-trusted-home__decision">
                <strong>Решение по заявке: одобрено</strong>
                <span>
                  {application.review_note
                    ? `Комментарий KIQ Cast: ${application.review_note}`
                    : 'Дополнительного комментария к решению нет.'}
                </span>
              </div>
            )}
            <div className="partners-trusted-home__actions">
              <button type="button" onClick={() => navigate('/studio')}>Открыть Студию</button>
            </div>
          </section>
        ) : !applicationsEnabled && !pending && routeStep === 'application' ? (
          <section className="partners-closed">
            <div className="partners-closed__status">Приём закрыт</div>
            <h1>Заявки временно не принимаются</h1>
            <p>
              KIQ Cast сейчас приостановил приём новых заявок на статус доверенного автора.
              Уже выданный код можно активировать как обычно.
            </p>
            {application?.status === 'rejected' && application.review_note && (
              <div className="partners-closed__previous">
                <strong>Комментарий к прошлой заявке</strong>
                <span>{application.review_note}</span>
              </div>
            )}
            <div className="partners-closed__actions">
              <button className="partners-button partners-button--primary" type="button" onClick={() => goToStep('trusted-code')}>
                У меня есть код
              </button>
              <button className="partners-button partners-button--quiet" type="button" onClick={() => goToStep('terms')}>
                Изучить условия
              </button>
            </div>
          </section>
        ) : routeStep === 'terms' ? (
          <PartnersTerms
            pending={pending}
            onApply={() => goToStep('application')}
            onCode={() => goToStep('trusted-code')}
          />
        ) : (
          <StudioAuthorGate
            open
            embedded
            mode="upgrade"
            application={application}
            availableVideos={reviewVideos}
            routeStep={routeStep}
            onRouteStepChange={goToStep}
            onResolved={resolveAuthorStatus}
            onSubmitApplication={submitApplication}
            onClose={() => navigate('/studio')}
          />
        )}
      </main>
    </div>
  );
};
