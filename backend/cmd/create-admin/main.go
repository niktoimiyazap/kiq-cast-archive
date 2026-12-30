// Creates a new administrator without embedding credentials in source code.
package main

import (
	"log"
	"os"

	"github.com/kiq_cast/backend/internal/admin"
	"github.com/kiq_cast/backend/internal/config"
	"github.com/kiq_cast/backend/internal/db"
	"github.com/kiq_cast/backend/internal/migrate"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	database, err := db.Connect(cfg.DBDSN)
	if err != nil {
		log.Fatal("database connection failed")
	}
	defer database.Close()
	dir := os.Getenv("MIGRATIONS_DIR")
	if dir == "" {
		dir = "./migrations"
	}
	if err = migrate.Run(database, dir); err != nil {
		log.Fatal(err)
	}
	svc := admin.NewService(admin.NewRepository(database), nil, "./uploads")
	user, err := svc.CreateAdmin(admin.CreateAdminRequest{
		Email: os.Getenv("ADMIN_EMAIL"), Username: os.Getenv("ADMIN_USERNAME"),
		DisplayName: os.Getenv("ADMIN_DISPLAY_NAME"), Password: os.Getenv("ADMIN_PASSWORD"),
	})
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("administrator created: id=%d", user.ID)
}
