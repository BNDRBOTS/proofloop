-- The agreed checks include the real command that opens the app.
ALTER TABLE verification_contracts ADD COLUMN start_command text NOT NULL DEFAULT 'pnpm start';
