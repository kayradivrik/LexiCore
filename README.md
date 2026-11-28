# LexiCore — Davetiyeli & Çevrimdışı Öncelikli İngilizce Öğrenme PWA

**LexiCore**, kendi VPS sunucunda tek komutta çalışabilen, **davet kodu (`LEXİCORE2027`)** ile korunan, SQLite bulut senkronizasyonlu ve telefonuna kurulduktan sonra **%100 çevrimdışı** çalışmaya devam eden tam kapsamlı İngilizce öğrenme uygulamasıdır.

## Özellikler

- **Zorunlu Giriş & Davet Kodu Kapısı (`LEXİCORE2027`)**: Davet kodu olmadan kayıt olunamaz (`LEXİCORE2027` ve `LEXICORE2027` desteklenir). Bir kez giriş yaptıktan sonra çevrimdışı modda çalışmaya devam eder, internet gelince VPS'teki SQLite DB ile otomatik eşitlenir.
- **45.000+ Çevrimdışı İngilizce Sözlük & 80 Türkçe Başlangıç Kartı**: WordNet 3.1 + CMUdict IPA + SUBTLEX sıklık sıralı 45.000 kelime + 5 Türkçe çevirili başlangıç destesi.
- **Gerçek SM-2 Aralıklı Tekrar Motoru**: `Tekrar (1dk)`, `Zor (12sa)`, `İyi (1g)`, `Kolay (4g)`, Geri Al (Undo) ve hızlı kart düzenleme.
- **A / B / C / D Kelime Testi & Hatalarımı Tekrar Et**: Sadece kelimeyi görerek 4 şıklı test; bilemediğin kelimeler kalıcı hata bankasına düşer ve doğru bildiğinde temizlenir.
- **Bağlam Stüdyosu & Cloze**: Metin yapıştır, tek kelime veya çok kelimeli kalıp seç, cümlesiyle kaydet ve boşluk doldurma çöz.
- **Gölgeleme (Shadowing) Laboratuvarı**: `0.75x / 1.0x / 1.25x` TTS + Web Speech STT yeşil/kırmızı telaffuz analizi + kendi sesini yerel kaydet & dinle.
- **Sıfır Bağımlılıklı VPS Backend (`server/`)**: Node.js 22+ yerleşik `node:sqlite` + `scrypt` + HMAC JWT + rate limiter + statik PWA sunumu.

---

## Yerel Geliştirme

```bash
npm install

# Terminal 1: Backend API + SQLite (port 3001)
npm run start:server

# Terminal 2: Frontend Vite dev sunucusu (/api otomatik 3001'e proxy'lenir)
npm run dev
```

Test ve derleme:
```bash
npm test
npm run typecheck
npm run build
```

---

## VPS Sunucunda Başlatma (2 Kolay Yöntem)

### Yöntem 1: Docker + Otomatik HTTPS (Önerilen)

1. Proje klasörünü VPS sunucuna kopyala (ör. `/opt/lexicore`).
2. `.env.example` dosyasını `.env` olarak kopyala:
   ```bash
   cp .env.example .env
   ```
3. **Domainin varsa (Otomatik ücretsiz Let's Encrypt HTTPS — iOS/Android PWA kurulumu ve mikrofon için en iyisi):**
   `.env` içine `DOMAIN=lexicore.senindomainin.com` yaz (DNS A kaydı VPS IP'ne baksın) ve çalıştır:
   ```bash
   docker compose --profile https up -d --build
   ```
4. **Domain olmadan sadece IP:3001 üzerinden çalıştırmak istersen:**
   ```bash
   docker compose up -d --build
   ```

Veritabanı `lexicore_data` Docker volume'ünde (`/app/data/lexicore.db`) kalıcı olarak saklanır.

---

### Yöntem 2: Docker Olmadan Doğrudan Node.js 22+ (PM2 / systemd)

VPS'te **Node.js 22+** kuruluysa:

```bash
npm ci
npm run build

# Davet kodunu özelleştirmek istersen:
export INVITE_CODES="LEXİCORE2027,LEXICORE2027"
export PORT=3001

# Doğrudan veya PM2 ile başlat:
pm2 start server/index.mjs --name lexicore
pm2 save
```

> **Not:** Telefondan PWA kurulumu (`Uygulamayı Telefona Kur`) ve mikrofon (`SpeechRecognition`) için sunucuyu HTTPS (Caddy veya Nginx + Certbot) arkasında yayınlaman önerilir.
