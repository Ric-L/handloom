package db

import (
	"context"
	"log"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

// SeedInitialCandidate inserts exactly one idempotent test/initial candidate record
// during deployment without modifying or deleting any existing candidate data.
// Remove this file and its call in cmd/server/main.go once no longer needed.
func SeedInitialCandidate(ctx context.Context, pool *pgxpool.Pool) error {
	hash, err := bcrypt.GenerateFromPassword([]byte("Candidate@2026"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	tag, err := pool.Exec(ctx, `
		INSERT INTO users (
			mobile_number, email, password_hash, role,
			full_name, father_name, mother_name, dob,
			country, state, district, address_line1
		) VALUES (
			'9000000001', 'seed.candidate@mhhdc.local', $1, 'APPLICANT',
			'Thangjam Thoibi Devi', 'Thangjam Ibomcha Singh', 'Thangjam Ibemhal Devi', '1998-05-14',
			'India', 'Manipur', 'Imphal West', 'Wangkhei Ningthem Pukhri Mapal, Imphal West'
		)
		ON CONFLICT (mobile_number) DO NOTHING
	`, string(hash))
	if err != nil {
		return err
	}

	if tag.RowsAffected() > 0 {
		log.Println("Initial seed candidate (9000000001) inserted.")
	} else {
		log.Println("Initial seed candidate (9000000001) already exists; skipping.")
	}
	return nil
}
