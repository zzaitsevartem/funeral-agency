# Локальные E2E

Запускаются через nginx с настоящими PostgreSQL и Redis на отдельном тестовом стенде. Требуется Google Chrome, Node.js, `PAYMENT_MODE=test` и `SEED_DEMO=true` на сервере; тестовая учётная запись администратора задаётся переменными. Тесты создают уникальные данные и не очищают общую базу. Никогда не указывайте production.

```sh
npm ci --prefix e2e
set -a
. /path/to/private-e2e.env
set +a
npm test --prefix e2e
```

Для запуска стенда используйте собственный закрытый env-файл и отдельный проект Compose.

```sh
docker compose --env-file /path/to/private-e2e.env -p favorit-e2e -f compose.yaml -f e2e/compose.yaml up --build --wait
```

Запускайте команду из корня репозитория. Тома PostgreSQL, Redis и загрузок создаются отдельно для проекта `favorit-e2e`; не добавляйте другие Compose-файлы, которые переназначают их. Для уничтожения тестовых данных используйте ту же команду с `down -v` только после проверки имени проекта.

Укажите отдельный `POSTGRES_PASSWORD` (случайная hex-строка, см. корневой README), `APP_PORT=8081`, `BACKEND_PORT=4001`, `E2E_BASE_URL=http://127.0.0.1:8081`, `ADMIN_ORIGIN=http://127.0.0.1:8081`, `PAYMENT_MODE=test`, `SEED_DEMO=true` и отдельные `ADMIN_ENTRY_SLUG`, `ADMIN_JWT_SECRET`, `ADMIN_BOOTSTRAP_TOKEN`. Формат переменных описан в корневом README. `ADMIN_EMAIL` и `ADMIN_PASSWORD` — данные тестовой регистрации. Тестовый пароль должен содержать минимум 15 символов.

Тесты ограничивают адрес стенда локальным HTTP. Трассы и снимки отключены, чтобы не сохранять секреты регистрации и входа. На новой тестовой базе первый прогон регистрирует администратора. При повторе используется существующая тестовая учётная запись.

Для нового независимого стенда задайте проверенное имя проекта и свободные порты в отдельном env-файле, например:

```sh
# /path/to/private-e2e-fresh.env: E2E_COMPOSE_PROJECT=favorit-e2e-fresh
# APP_PORT=8082, BACKEND_PORT=4002
# E2E_BASE_URL=http://127.0.0.1:8082, ADMIN_ORIGIN=http://127.0.0.1:8082
set -a
. /path/to/private-e2e-fresh.env
set +a
docker compose --env-file /path/to/private-e2e-fresh.env -p "$E2E_COMPOSE_PROJECT" -f compose.yaml -f e2e/compose.yaml up --build --wait
# Только для новой тестовой базы: заполнить демоданные существующим seed.
docker compose --env-file /path/to/private-e2e-fresh.env -p "$E2E_COMPOSE_PROJECT" -f compose.yaml -f e2e/compose.yaml exec -T backend node prisma/seed.mjs
npm test --prefix e2e
```

Имя по умолчанию — `favorit-e2e`. Допускается суффикс из строчных латинских букв, цифр и дефисов после `favorit-e2e-`. Выбирайте уникальное имя и свободные порты; существующие проекты и тома сохраняйте. Перед тестами проверяются тома проекта и опубликованный порт nginx.
