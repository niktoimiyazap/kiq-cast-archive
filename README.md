# KiqCast

> **Архивный репозиторий.** Проект KIQ Cast закрыт и опубликован в открытом доступе как снимок исходного кода без истории коммитов.
>
> Секреты, `.env`, пользовательские медиа (`backend/uploads/`), сборочные артефакты и внутренние deploy-скрипты исключены. Для локального запуска используйте `.env.example`.

Платформа для видео-стриминга KiqCast.

Актуальные сценарии, запуск админки, проверки и границы реализации: [IMPLEMENTATION.md](IMPLEMENTATION.md).

## Архитектура проекта

```
kiq_cast/
├── backend/               # Серверная часть (Go 1.22+, Fiber v2, MySQL, sqlx)
│   ├── cmd/server/        # Точка входа в сервер
│   ├── internal/          # Бизнес-логика (auth, users, likes, follows, mailer, migrate, config)
│   ├── migrations/        # SQL миграции базы данных
│   ├── docker-compose.yml # MySQL 8.0 и MailHog
│   ├── .env.example       # Шаблон переменных окружения бэкенда
│   └── README.md          # Полная документация API бэкенда
│
├── frontend/              # Клиентская часть (React 19, TypeScript, Vite, TailwindCSS)
│   ├── src/               # Компоненты, страницы, стили
│   │   ├── api/kiqApi.ts  # Интеграция с API бэкенда
│   │   ├── components/    # UI компоненты (видеоплеер, модалка входа/регистрации и т.д.)
│   │   └── pages/         # Страницы приложения
│   ├── vite.config.ts     # Проксирование /api -> http://127.0.0.1:8080
│   └── package.json
│
└── README.md              # Данный файл
```

---

## Инструкция по запуску

### 1. Запуск базы данных (MySQL)

Самый быстрый способ — запустить контейнеры через Docker Compose:

```powershell
cd backend
docker compose up -d
```

Это запустит:
- **MySQL 8.0**: порт `3306` (`root` / `secret`, база `kiq_cast`)
- **MailHog**: Web UI доступен на [http://localhost:8025](http://localhost:8025) (здесь можно смотреть отправленные коды верификации email и OTP)

---

### 2. Запуск бэкенда (Go)

1. Перейдите в папку `backend`:
   ```powershell
   cd backend
   ```
2. Убедитесь, что файл `.env` создан (если нет — скопируйте `.env.example` в `.env`).
3. Запустите бэкенд:
   ```powershell
   go run ./cmd/server
   ```

*Сервер запустится на [http://localhost:8080](http://localhost:8080). Все SQL-миграции накатятся автоматически при старте.*  
*Проверка здоровья сервера: [http://localhost:8080/health](http://localhost:8080/health)*

---

### 3. Запуск фронтенда (React / Vite)

1. В отдельном окне терминала перейдите в папку `frontend`:
   ```powershell
   cd frontend
   ```
2. Установите зависимости (если ещё не установлены):
   ```powershell
   npm install
   ```
3. Запустите dev-сервер:
   ```powershell
   npm run dev
   ```

*Интерфейс откроется по адресу: [http://localhost:5173](http://localhost:5173).*  
*Vite автоматически перенаправляет все запросы `/api/*` на бэкенд `http://127.0.0.1:8080`.*
