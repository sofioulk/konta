-- Fictitious pre-Phase-3 records for upgrade rehearsals in konta_phase3_legacy.
-- Run only against the separate test MySQL server after copying the six-table
-- baseline schema and migration ledger. Never run against konta_db.

INSERT INTO users (id, name, email, password, created_at, updated_at)
VALUES (1, 'Synthetic Legacy', 'legacy@example.invalid', 'synthetic-disabled-login', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO accounts (id, user_id, numero_compte, libelle_compte, type_compte) VALUES
  (1, 1, '3421', 'Synthetic clients', 'Actif'),
  (2, 1, '4411', 'Synthetic suppliers', 'Passif'),
  (3, 1, '7111', 'Synthetic sales', 'Produits'),
  (4, 1, '6111', 'Synthetic purchases', 'Charges'),
  (5, 1, '4455', 'Synthetic VAT billed', 'Passif'),
  (6, 1, '3455', 'Synthetic VAT recoverable', 'Actif'),
  (7, 1, '5141', 'Synthetic bank', CONVERT(0x5472C3A9736F7265726965 USING utf8mb4)),
  (8, 1, '5161', 'Synthetic cash', CONVERT(0x5472C3A9736F7265726965 USING utf8mb4));

INSERT INTO journals (id, user_id, code_journal, libelle_journal, type_journal) VALUES
  (1, 1, 'AC', 'Synthetic purchases', 'Achats'),
  (2, 1, 'VE', 'Synthetic sales', 'Ventes'),
  (3, 1, 'BQ', 'Synthetic bank', CONVERT(0x5472C3A9736F7265726965 USING utf8mb4)),
  (4, 1, 'CA', 'Synthetic cash', CONVERT(0x5472C3A9736F7265726965 USING utf8mb4)),
  (5, 1, 'OD', 'Synthetic general', CONVERT(0x47C3A96EC3A972616C USING utf8mb4));

INSERT INTO entries (id, user_id, journal_id, date_ecriture, reference, libelle_ecriture)
VALUES (1, 1, 3, '2026-01-05', 'LEGACY-SYNTHETIC-001', 'Synthetic transfer');

INSERT INTO entry_lines (id, entry_id, user_id, account_id, debit_centimes, credit_centimes, ordre) VALUES
  (1, 1, 1, 7, 10000, 0, 1),
  (2, 1, 1, 8, 0, 10000, 2);

INSERT INTO vat_snapshots
  (id, user_id, periode_debut, periode_fin, tva_collectee_centimes,
   tva_deductible_centimes, montant_net_centimes, date_generation)
VALUES (1, 1, '2026-01-01', '2026-01-31', 2000, 500, 1500, CURRENT_TIMESTAMP);
