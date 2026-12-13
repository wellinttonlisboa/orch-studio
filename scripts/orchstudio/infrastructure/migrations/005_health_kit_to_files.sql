-- 2.x: doctor check "kit" -> "files" (Orch Studio files in projects).
UPDATE health_checks SET key = 'files', name = 'Orch Studio files' WHERE key = 'kit';
UPDATE health_checks SET fix = replace(fix, 'orch init --update-kit', 'orch init --update-files') WHERE fix LIKE '%update-kit%';