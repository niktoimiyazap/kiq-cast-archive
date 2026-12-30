package trust

import (
    "fmt"
    "time"

    "github.com/jmoiron/sqlx"
)

// ExpireInactiveAuthors removes publishing privileges once the six-month grant ends.
// Run at startup and periodically; the check also takes place in video writes.
func ExpireInactiveAuthors(db *sqlx.DB) (int64, error) {
    result, err := db.Exec(`UPDATE users SET author_status = 'regular'
        WHERE author_status = 'trusted' AND trusted_at IS NOT NULL
        AND trusted_at <= DATE_SUB(NOW(), INTERVAL 6 MONTH)`)
    if err != nil { return 0, fmt.Errorf("expire trusted authors: %w", err) }
    return result.RowsAffected()
}

func RunExpiryMaintenance(db *sqlx.DB, done <-chan struct{}, onError func(error)) {
    check := func() {
        if _, err := ExpireInactiveAuthors(db); err != nil { onError(err) }
    }
    check()
    ticker := time.NewTicker(time.Minute)
    defer ticker.Stop()
    for {
        select {
        case <-done: return
        case <-ticker.C: check()
        }
    }
}
