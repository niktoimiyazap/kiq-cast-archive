.PHONY: run build tidy docker-up docker-down migrate-up migrate-down lint

# ─── Variables ────────────────────────────────────────────────────────────────
BINARY   := bin/server
MAIN     := ./cmd/server
GOFLAGS  :=

# ─── Development ──────────────────────────────────────────────────────────────

## run: start the server (reads .env automatically)
run:
	go run $(MAIN)

## build: compile to bin/server
build:
	go build -o $(BINARY) $(MAIN)

## tidy: tidy and vendor Go modules
tidy:
	go mod tidy

## test: run all tests
test:
	go test -race -cover ./...

## lint: run golangci-lint (install separately)
lint:
	golangci-lint run ./...

# ─── Docker ───────────────────────────────────────────────────────────────────

## docker-up: start MySQL + MailHog containers
docker-up:
	docker compose up -d

## docker-down: stop and remove containers
docker-down:
	docker compose down

## docker-logs: follow container logs
docker-logs:
	docker compose logs -f

# ─── Database ─────────────────────────────────────────────────────────────────
# Migrations run automatically on startup.
# Use the targets below only for manual control with the `migrate` CLI tool.
# Install: go install -tags 'mysql' github.com/golang-migrate/migrate/v4/cmd/migrate@latest

DB_DSN ?= "mysql://root:secret@tcp(127.0.0.1:3306)/kiq_cast"

## migrate-up: apply all pending migrations
migrate-up:
	migrate -database $(DB_DSN) -path ./migrations up

## migrate-down: roll back the last migration
migrate-down:
	migrate -database $(DB_DSN) -path ./migrations down 1

## migrate-status: show migration version and dirty state
migrate-status:
	migrate -database $(DB_DSN) -path ./migrations version
