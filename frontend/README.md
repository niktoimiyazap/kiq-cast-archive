# KIQ Cast

Платформа для видео-стриминга Kiq Cast.

## Структура проекта

- **Frontend** - React приложение (текущая директория)
- **Frontend** — React + Vite + TypeScript приложение (текущая директория `frontend/`)
- **Backend** — Go + Fiber + MySQL REST API (директория `backend/`)

## Frontend

Frontend часть платформы Kiq Cast.
Построен на React 19, TypeScript, Vite и TailwindCSS.

## Требования

- Node.js 18+
- Go 1.22+ (для бэкенда)
- Docker / MySQL 8.0 (для базы данных бэкенда)

## Быстрый старт

### Frontend

1. **Установите зависимости:**
   ```bash
   npm install
   ```

2. **Запустите dev сервер:**
   ```bash
   npm run dev
   ```
   Приложение откроется на `http://localhost:5173`.
   Все запросы к `/api` автоматически проксируются через Vite на бэкенд `http://127.0.0.1:8080`.

### Backend (Go)

Подробная инструкция в [../backend/README.md](../backend/README.md):
1. Запустите MySQL: `cd ../backend && docker compose up -d`
2. Запустите сервер: `go run ./cmd/server` (порт `8080`)

## Project Structure

- `/src/components` - Reusable UI components grouped by feature (video, author, playlist, etc.)
- `/src/pages` - Main page views (Home, Video, Author, Playlist)
- `/src/assets` - Static assets (icons, images)
- `/public` - Public static files

## Key Features

- **Video Player**: Custom HTML5 player with ambient mode and quality settings.
- **Animations**: Powered by Framer Motion (interactions, page transitions).
- **Styling**: TailwindCSS with custom theme variables (see `src/index.css` and `tailwind.config.js` logic).

## Сборка

### Frontend

Для создания production сборки:

```bash
npm run build
```

Артефакты будут сгенерированы в директории `/dist`.

### Backend

```bash
cd ../backend
go build -o bin/server ./cmd/server
./bin/server
```

## Документация

- **Frontend**: См. текущий README
- **Backend API**: См. `../backend/README.md` для полной документации API и миграций
