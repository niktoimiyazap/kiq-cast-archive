# KiqCast Backend

REST API для платформы KiqCast, написанный на Go (Fiber v2 + MySQL).

Актуальная инструкция для видео, модерации и админки: [../IMPLEMENTATION.md](../IMPLEMENTATION.md).

Новые API: `GET /platform/settings`, `GET/PATCH /admin/settings`, `PATCH /admin/videos/:id/moderation` (`is_blocked`, `reason`), `GET /admin/audit`, `GET/POST /videos/:id/comments`, `DELETE /comments/:id`. Все пути относительно `/api/v1`; настройки и модерация доступны только администратору.

## Стек

| Компонент | Технология |
|-----------|------------|
| HTTP-фреймворк | [Fiber v2](https://gofiber.io/) |
| База данных | MySQL 8.0 (через `sqlx`) |
| Аутентификация | JWT (access + refresh) + OTP по email |
| Конфигурация | `.env` / переменные окружения |
| Миграции | Встроенный runner (`internal/migrate`) |
| Email (dev) | Логирование в stdout / MailHog |
| Email (prod) | SMTP |

---

## Быстрый старт

### 1. Клонирование и зависимости

```bash
git clone ...
cd backend
go mod tidy
```

### 2. Запуск инфраструктуры (MySQL + MailHog)

```bash
make docker-up
```

- MySQL доступен на `localhost:3306`  
- MailHog Web UI: [http://localhost:8025](http://localhost:8025)

### 3. Конфигурация

Скопируйте `.env.example` в `.env` (уже готов для дева):

```bash
cp .env.example .env
```

Обязательно задайте JWT-секреты:

```bash
# Генерация безопасных секретов:
openssl rand -hex 32  # для JWT_ACCESS_SECRET
openssl rand -hex 32  # для JWT_REFRESH_SECRET
```

### 4. Запуск сервера

```bash
make run
# или
go run ./cmd/server
```

Миграции применяются **автоматически** при старте.

---

## API

Базовый URL: `http://localhost:8080/api/v1`

### Auth

| Метод | Путь | Auth | Описание |
|-------|------|------|----------|
| POST | `/auth/register` | нет | Регистрация (отправляет OTP на email) |
| POST | `/auth/verify-email` | нет | Подтверждение email по OTP |
| POST | `/auth/resend-verification` | нет | Повторная отправка OTP подтверждения email |
| POST | `/auth/login` | нет | Вход (отправляет OTP на email) |
| POST | `/auth/verify-otp` | нет | Подтверждение OTP → возвращает токены |
| POST | `/auth/refresh` | нет | Обновление access token |
| POST | `/auth/logout` | нет | Выход (отзыв refresh token) |
| GET  | `/auth/me` | 🔒 | Профиль текущего пользователя |

### Users & Profile

| Метод | Путь | Auth | Описание |
|-------|------|------|----------|
| GET   | `/users/me` | 🔒 | Полный профиль текущего пользователя |
| PATCH | `/users/me` | 🔒 | Обновление профиля (`username`, `display_name`, `bio`, `avatar_url`) |
| PUT   | `/users/me/password` | 🔒 | Смена пароля (`old_password`, `new_password`) |
| GET   | `/users/:id` | нет | Публичный профиль пользователя по ID |
| GET   | `/users/by-username/:username` | нет | Публичный профиль пользователя по username |

### Follows (Подписки)

| Метод | Путь | Auth | Описание |
|-------|------|------|----------|
| POST   | `/users/:id/follow` | 🔒 | Подписаться на пользователя |
| DELETE | `/users/:id/follow` | 🔒 | Отписаться от пользователя |
| GET    | `/users/:id/follow-status` | opt 🔒 | Статус отношений (is_following, is_followed_by, счетчики) |
| GET    | `/users/:id/followers` | opt 🔒 | Список подписчиков (пагинация `?page=1&limit=20`) |
| GET    | `/users/:id/following` | opt 🔒 | Список подписок (пагинация `?page=1&limit=20`) |

### Likes

Поддерживаемые типы (`type`): `episode` | `podcast` | `comment` | `video`

| Метод | Путь | Auth | Описание |
|-------|------|------|----------|
| GET    | `/likes/:type/:id` | opt 🔒 | Количество лайков + флаг `is_liked` |
| POST   | `/likes/:type/:id` | 🔒  | Поставить лайк (идемпотентно) |
| DELETE | `/likes/:type/:id` | 🔒  | Убрать лайк (идемпотентно) |
| GET    | `/likes/:type`     | 🔒  | Список ID сущностей, лайкнутых пользователем |
| GET    | `/dislikes/:type/:id` | opt 🔒 | Количество дизлайков + флаг `is_disliked` |
| POST   | `/dislikes/:type/:id` | 🔒 | Поставить дизлайк; текущий лайк заменяется |
| DELETE | `/dislikes/:type/:id` | 🔒 | Убрать дизлайк |

Like и dislike хранятся как одна взаимоисключающая реакция пользователя на сущность.

### Примеры запросов

**Регистрация:**
```bash
curl -X POST http://localhost:8080/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"Secret123"}'
```

**Подтверждение email (OTP из лога / MailHog):**
```bash
curl -X POST http://localhost:8080/api/v1/auth/verify-email \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","code":"123456"}'
```

**Вход:**
```bash
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"Secret123"}'
```

**Подтверждение OTP входа:**
```bash
curl -X POST http://localhost:8080/api/v1/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","code":"654321"}'
# → {"access_token":"...","refresh_token":"...","expires_in":900}
```

**Защищённый маршрут:**
```bash
curl http://localhost:8080/api/v1/auth/me \
  -H "Authorization: Bearer <access_token>"
```

---

## Переменные окружения

| Переменная | По умолчанию | Описание |
|-----------|-------------|----------|
| `SERVER_PORT` | `8080` | Порт HTTP-сервера |
| `APP_ENV` | `development` | `development` или `production` |
| `DB_HOST` | `127.0.0.1` | Хост MySQL |
| `DB_PORT` | `3306` | Порт MySQL |
| `DB_USER` | `root` | Пользователь MySQL |
| `DB_PASSWORD` | — | Пароль MySQL |
| `DB_NAME` | `kiq_cast` | Имя БД |
| `JWT_ACCESS_SECRET` | **обязательно** | Секрет для access JWT |
| `JWT_REFRESH_SECRET` | **обязательно** | Секрет для refresh JWT |
| `JWT_ACCESS_TTL_MINUTES` | `15` | Время жизни access token |
| `JWT_REFRESH_TTL_DAYS` | `7` | Время жизни refresh token |
| `OTP_TTL_MINUTES` | `10` | Время жизни OTP кода |
| `OTP_MAX_ATTEMPTS` | `3` | Макс. кодов за OTP_TTL_MINUTES |
| `MIGRATIONS_DIR` | `./migrations` | Путь к папке миграций |
| `SMTP_HOST` | `localhost` | SMTP хост (prod) |
| `SMTP_PORT` | `25` | SMTP порт (prod) |
| `SMTP_FROM` | `noreply@kiqcast.com` | Email отправителя |

---

## Структура проекта

```
backend/
├── cmd/
│   └── server/
│       └── main.go           # Точка входа
├── internal/
│   ├── auth/                 # Аутентификация (регистрация, OTP, JWT)
│   ├── config/               # Загрузка конфигурации из .env / env vars
│   ├── db/                   # Подключение к MySQL и connection pool
│   ├── follows/              # Подписки (followers / following)
│   ├── likes/                # Полиморфные лайки
│   ├── mailer/               # Email-отправка (log / SMTP)
│   ├── middleware/           # JWT protected / optional middleware
│   ├── migrate/              # Автоматический SQL runner миграций
│   └── users/                # Профили пользователей и смена пароля
├── migrations/
│   ├── 001_create_users.up.sql
│   ├── 001_create_users.down.sql
│   ├── 002_create_otp_codes.up.sql
│   ├── 002_create_otp_codes.down.sql
│   ├── 003_create_refresh_tokens.up.sql
│   ├── 003_create_refresh_tokens.down.sql
│   ├── 004_create_likes.up.sql
│   ├── 004_create_likes.down.sql
│   ├── 005_add_user_profile_fields.up.sql
│   ├── 005_add_user_profile_fields.down.sql
│   ├── 006_create_follows.up.sql
│   └── 006_create_follows.down.sql
├── .env                      # Локальный конфиг (не в git)
├── .env.example              # Шаблон конфига
├── docker-compose.yml        # MySQL + MailHog
├── go.mod
├── Makefile
└── README.md
```

---

## Команды

```bash
make run          # Запуск сервера
make build        # Сборка бинарника
make test         # Тесты
make docker-up    # Запуск MySQL + MailHog
make docker-down  # Остановка контейнеров
```
