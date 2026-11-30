# The AbotSari API image (deploy/aws/docker-compose.yml runs it as migrate, web, queue and
# scheduler). Build context: apps/backend. FrankenPHP is PHP 8.4 with Caddy built in, so there is
# no nginx/php-fpm pair, and Caddy handles HTTPS certificates.
FROM dunglas/frankenphp:1-php8.4-bookworm

RUN install-php-extensions pdo_mysql pcntl zip intl bcmath sockets exif gd opcache

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY docker/php.ini $PHP_INI_DIR/conf.d/zz-abotsari.ini
COPY docker/Caddyfile /etc/frankenphp/Caddyfile

WORKDIR /app

# Packages first, so a code-only change reuses this cached layer.
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction

COPY . .
# APP_ENV=build: the production config check (ProviderConfigurationValidator) runs at start, with
# the real env vars, not here at build time where there are none.
RUN composer dump-autoload --optimize --no-dev \
    && APP_ENV=build php artisan package:discover \
    && chmod +x docker/start.sh

CMD ["docker/start.sh", "web"]
