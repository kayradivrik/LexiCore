#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Bu script root (sudo) ile çalıştırılmalıdır: sudo bash $0"
  exit 1
fi

APP_DIR="/home/kayra/lexicore"
DOMAIN="lexicore.tech"
WWW_DOMAIN="www.lexicore.tech"
CERT_EMAIL="Kayrakuzeyd@gmail.com"

echo "=== 1. Eski PM2 sürecini (varsa) durdur ve Systemd servisini kur ==="
su - kayra -c 'export PATH=$PATH:/home/kayra/.nvm/versions/node/v26.13.1/bin; pm2 delete lexicore >/dev/null 2>&1 || true'
cp "$APP_DIR/deploy/lexicore.service" /etc/systemd/system/lexicore.service
chmod 644 /etc/systemd/system/lexicore.service
systemctl daemon-reload
systemctl enable --now lexicore.service
sleep 2
systemctl is-active --quiet lexicore.service
echo "[OK] lexicore.service aktif (127.0.0.1:3002)"

echo "=== 2. Sertleştirilmiş Nginx sanal sunucusunu etkinleştir ==="
cp "$APP_DIR/deploy/lexicore.tech.nginx" "/etc/nginx/sites-available/$DOMAIN"
chmod 644 "/etc/nginx/sites-available/$DOMAIN"
ln -sf "/etc/nginx/sites-available/$DOMAIN" "/etc/nginx/sites-enabled/$DOMAIN"
nginx -t
systemctl reload nginx
echo "[OK] Nginx vhost ($DOMAIN) aktif"

echo "=== 3. HTTPS Sertifikası (Let's Encrypt Certbot) ==="
RESOLVED_IP="$(getent ahostsv4 "$DOMAIN" | awk '{print $1; exit}' || true)"
if [[ -n "$RESOLVED_IP" ]]; then
  echo "DNS çözümü tespit edildi ($DOMAIN -> $RESOLVED_IP). Certbot çalıştırılıyor..."
  certbot --nginx \
    -d "$DOMAIN" -d "$WWW_DOMAIN" \
    --non-interactive --agree-tos --email "$CERT_EMAIL" \
    --redirect --hsts --staple-ocsp || {
      echo "[UYARI] Certbot doğrulaması başarısız oldu (Cloudflare NS henüz aktifleşmemiş veya proxy arkasında olabilir)."
      echo "Cloudflare NS aktif olduğunda sadece şu komutu çalıştırın:"
      echo "  sudo certbot --nginx -d $DOMAIN -d $WWW_DOMAIN --redirect --hsts"
    }
else
  echo "[UYARI] $DOMAIN DNS kaydı henüz internette çözümlenmiyor (Cloudflare pending)."
  echo "Cloudflare Overview sayfasındaki 2 nameserver'ı domain firmanıza girdikten sonra şu komutu çalıştırın:"
  echo "  sudo certbot --nginx -d $DOMAIN -d $WWW_DOMAIN --non-interactive --agree-tos --email $CERT_EMAIL --redirect --hsts"
fi

echo "=== 4. Güvenlik Denetimi (UFW, Fail2ban, Açık Portlar, Dosya İzinleri) ==="
chmod 600 "$APP_DIR/.env"
chmod 700 "$APP_DIR/data"
chown -R kayra:kayra "$APP_DIR"

echo "--- UFW Durumu ---"
ufw status verbose || true
echo "--- Fail2ban Durumu ---"
fail2ban-client status || true
echo "--- Dinleyen Portlar (3002 yalnızca 127.0.0.1 olmalı!) ---"
ss -tulpn | grep -E ':22|:80|:443|:3002' || true
echo "--- Yerel Sağlık Kontrolü ---"
curl -fsS http://127.0.0.1:3002/api/health
echo ""
echo "[TAMAM] LexiCore VPS kurulumu tamamlandı!"
