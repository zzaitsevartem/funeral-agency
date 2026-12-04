-- Repair the seven verified transliteration-corrupted series labels.
-- Exact current-name guards preserve any category that was manually renamed.
UPDATE "Category" AS category
SET "name" = corrections.correct_name,
    "updatedAt" = CURRENT_TIMESTAMP
FROM (VALUES
  ('seriya_elegiya_1', 'Серия Элегия 1', 'Серыйа елегыйа 1'),
  ('seriya_italiya_1', 'Серия Италия 1', 'Серыйа италыйа 1'),
  ('seriya_klassika_1', 'Серия Классика 1', 'Серыйа классика 1'),
  ('seriya_pegas_1', 'Серия Пегас 1', 'Серыйа пегас 1'),
  ('seriya_piter_1', 'Серия Питер 1', 'Серыйа питер 1'),
  ('seriya_standart_1', 'Серия Стандарт 1', 'Серыйа стандарт 1'),
  ('seriya_uzornyy', 'Серия Узорный', 'Серыйа узорныы')
) AS corrections(slug, correct_name, known_typo)
WHERE category.slug = corrections.slug
  AND category.name = corrections.known_typo;
