// Package migrate provides a lightweight SQL migration runner.
// It reads all *.up.sql files from the given directory, executes them in
// lexicographic order, and tracks applied migrations in a schema_migrations table.
package migrate

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/jmoiron/sqlx"
)

const createMigrationsTable = `
CREATE TABLE IF NOT EXISTS schema_migrations (
    version     VARCHAR(255) NOT NULL,
    applied_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`

// Run applies all pending *.up.sql migrations from the given directory.
func Run(db *sqlx.DB, dir string) error {
	// Ensure tracking table exists
	if _, err := db.Exec(createMigrationsTable); err != nil {
		return fmt.Errorf("migrate: create table: %w", err)
	}

	// Load already applied migrations
	applied := map[string]bool{}
	rows, err := db.Queryx(`SELECT version FROM schema_migrations`)
	if err != nil {
		return fmt.Errorf("migrate: query applied: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var v string
		if err = rows.Scan(&v); err != nil {
			return fmt.Errorf("migrate: scan version: %w", err)
		}
		applied[v] = true
	}

	// Collect *.up.sql files
	pattern := filepath.Join(dir, "*.up.sql")
	files, err := filepath.Glob(pattern)
	if err != nil {
		return fmt.Errorf("migrate: glob: %w", err)
	}
	sort.Strings(files)

	for _, file := range files {
		version := strings.TrimSuffix(filepath.Base(file), ".up.sql")
		if applied[version] {
			continue
		}

		content, err := os.ReadFile(file)
		if err != nil {
			return fmt.Errorf("migrate: read %s: %w", file, err)
		}

		// Execute each statement separately (split on ;)
		for _, stmt := range splitStatements(string(content)) {
			if _, err = db.Exec(stmt); err != nil {
				return fmt.Errorf("migrate: exec %s: %w", version, err)
			}
		}

		if _, err = db.Exec(
			`INSERT INTO schema_migrations (version) VALUES (?)`, version,
		); err != nil {
			return fmt.Errorf("migrate: record version %s: %w", version, err)
		}

		log.Printf("migrate: applied %s", version)
	}

	return nil
}

// splitStatements splits a SQL file content into individual statements by ";".
func splitStatements(sql string) []string {
	raw := strings.Split(sql, ";")
	stmts := make([]string, 0, len(raw))
	for _, s := range raw {
		s = strings.TrimSpace(s)
		if s != "" {
			stmts = append(stmts, s)
		}
	}
	return stmts
}
