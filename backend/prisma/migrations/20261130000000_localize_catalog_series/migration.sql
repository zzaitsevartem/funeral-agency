BEGIN;

UPDATE "Category"
SET "slug" = REPLACE("slug", 'seriya_piter_1', 'seriya_lak_1'),
    "path" = REPLACE("path", 'seriya_piter_1', 'seriya_lak_1'),
    "name" = CASE
      WHEN "name" IN ('Серия Питер 1', 'Серыйа питер 1') THEN 'Лакированная серия № 1'
      ELSE "name"
    END,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE starts_with("path", '/catalog/groby_derevyannye/groby_lakirovannye/seriya_piter_1/');

UPDATE "Product"
SET "slug" = REPLACE("slug", 'seriya_piter_1', 'seriya_lak_1'),
    "path" = REPLACE("path", 'seriya_piter_1', 'seriya_lak_1'),
    "name" = REPLACE("name", 'Серия Питер 1', 'Лакированная серия № 1'),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE starts_with("path", '/catalog/groby_derevyannye/groby_lakirovannye/seriya_piter_1/');

COMMIT;
