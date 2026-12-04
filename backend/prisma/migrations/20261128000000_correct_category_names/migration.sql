-- Repair only the five catalog categories identified in the storefront audit.
-- Match the stable slug and a known seeded/screenshot spelling so manually
-- renamed categories remain untouched. Slugs and paths stay unchanged.
UPDATE "Category" AS category
SET "name" = corrections.correct_name,
    "updatedAt" = CURRENT_TIMESTAMP
FROM (VALUES
  ('groby_belye', 'Гробы белые', ARRAY['Гробы беле', 'Гробые беле', 'Гробы белые']),
  ('groby_dvukhkryshechnye', 'Гробы двухкрышечные', ARRAY['Гробы двухкрышечне', 'Гроб двухкрышечне', 'Гробы двухкрышечные']),
  ('groby_detskie', 'Гробы детские', ARRAY['Гробы децкие', 'Гробы детцкие', 'Гроб детцкие', 'Гробы детские']),
  ('groby_kombinirovannye_derevo_tkan', 'Гробы комбинированные дерево и ткань', ARRAY['Гробы комбинированне дерево ткан', 'Комбинированне дерево ткан', 'Гробы комбинированные дерево и ткань']),
  ('groby_musulmanskie', 'Гробы мусульманские', ARRAY['Гробы мусулманские', 'Гробы мусульманские', 'Мусульманские'])
) AS corrections(slug, correct_name, known_names)
WHERE category.slug = corrections.slug
  AND category.name = ANY(corrections.known_names);
