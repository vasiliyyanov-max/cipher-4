# CIPHER-4 v1.5.0 — Cloudflare Pages + Functions + D1 (бесплатный старт)

## Что в комплекте
- `index.html`, `manifest.webmanifest`, `sw.js`, `icons/` — игра и PWA.
- `functions/api/events.js` — POST `/api/events`, приём событий аналитики.
- `functions/api/admin/analytics.js` — GET `/api/admin/analytics`, отчёт D1/D7 и активности.
- `schema.sql` — схема таблицы D1.

## Публикация через GitHub (рекомендуемый путь)
1. Распакуйте архив и загрузите **содержимое этой папки** в корень нового GitHub-репозитория. В корне должны лежать `index.html`, `manifest.webmanifest`, папка `functions/`, `icons/`, `sw.js`.
2. В Cloudflare откройте Workers & Pages → Create application → Pages → Connect to Git.
3. Выберите репозиторий. Framework preset: None. Build command оставьте пустым. Build output directory: `/` (если интерфейс не принимает `/`, используйте `.`). Сохраните и выполните deploy.
4. Откройте созданный адрес `https://<project>.pages.dev` и проверьте загрузку игры. На этом шаге игра уже доступна, но API аналитики заработает после настройки D1.

## Создание D1
1. Cloudflare Dashboard → Storage & databases → D1 SQL Database → Create database.
2. Имя: `cipher4-analytics`.
3. Откройте базу → Console → вставьте весь текст из `schema.sql` → Execute.
4. Pages → проект `cipher4` → Settings → Functions → D1 database bindings → Add binding.
5. Variable name: `DB`. Database: `cipher4-analytics`. Сохраните.
6. В настройках Pages добавьте Secret `ANALYTICS_ADMIN_TOKEN` со случайной длинной строкой. Не используйте этот токен в HTML, GitHub или публичных сообщениях.
7. Выполните новый deployment (Redeploy), чтобы binding и secret применились.

## Проверка
- Откройте сайт по HTTPS.
- В настройках игры включите согласие на анонимную аналитику.
- Откройте игру, начните и завершите тестовую партию, если нужно.
- Для проверки API можно отправить тестовый POST из DevTools Console (замените дату на текущую UTC-дату):

```js
fetch('/api/events', {
  method: 'POST',
  headers: {'Content-Type':'application/json'},
  body: JSON.stringify({
    id: 'testvisitor123456', event: 'app_open',
    lang: 'uk', day: new Date().toISOString().slice(0,10)
  })
}).then(r => r.json()).then(console.log)
```

- Отчёт администратора: `https://<project>.pages.dev/api/admin/analytics`.
  Для просмотра используйте запрос с заголовком `Authorization: Bearer <ваш токен>` через API-клиент или curl. Не публикуйте токен.

## Важно
- Используйте Git integration. Для Pages Functions простая загрузка ZIP через Direct Upload не подходит: Cloudflare указывает, что Direct Upload из Dashboard не поддерживает Functions.
- В этой версии нет глобального рейтинга. Результаты и достижения игроков остаются локальными.
- Аналитика включается только после согласия пользователя. Перед публичным продвижением разместите понятную политику конфиденциальности с описанием собираемых данных, цели, срока хранения и контакта оператора.
- На Free действуют квоты. При превышении дневной квоты Workers/D1 аналитика может перестать принимать события; сама игра должна продолжить работу. Не включайте автоматический переход на платный план.
- Установку PWA проверяйте на реальных устройствах. Android: Chrome → меню → Install app / Add to Home screen. iPhone: Safari → Share → Add to Home Screen.
