# Как выложить INDEXITY AI в Google Play (самый лёгкий способ)

## Шаг 1. Загрузить проект на GitHub
1. Зарегистрируйся на https://github.com
2. Нажми **New repository**, назови его `indexity-ai`
3. Распакуй архив `indexity-ai-package.zip` и загрузи все файлы в репозиторий

## Шаг 2. Разместить сервер в интернете (Render)
1. Зайди на https://render.com (можно войти через GitHub)
2. Нажми **New → Web Service** и выбери репозиторий `indexity-ai`
3. Настройки:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
4. Нажми **Create Web Service** и дождись ссылки вида `https://indexity-ai.onrender.com`

## Шаг 3. Скачать готовый `.apk` / `.aab` (PWABuilder)
1. Открой https://www.pwabuilder.com
2. Вставь свою ссылку `https://...onrender.com` и нажми **Start**
3. Нажми **Package for stores → Android → Generate Package**
4. Скачай архив с готовыми файлами `.apk` (для теста на телефоне) и `.aab` (для Google Play)

## Шаг 4. Выложить в Google Play (по желанию)
1. Открой https://play.google.com/console (нужен аккаунт разработчика Google Play — $25 один раз)
2. Создай приложение, загрузи `.aab`, иконку `public/indexity-avatar.jpg`, скриншоты и описание
