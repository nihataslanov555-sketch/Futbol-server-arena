# Futbol Arena 3D — öz multiplayer serverimiz (1v1)

Bu qovluq oyunumuz üçün Node.js + Socket.IO əsasında ilkin multiplayer serveridir.

## Hazır olanlar
- Serverin işləkliyini yoxlamaq üçün `/health` və `/` endpoint-ləri
- Otaq yaratmaq və kodla qoşulmaq
- Təsadüfi rəqib axtarışı (`match:quick`)
- 1v1 matç otaqları və oyunçu komandalarının təyin edilməsi
- Oyunçu hərəkət inputlarının serverə ötürülməsi
- Serverdən 20 dəfə/saniyə oyun vəziyyətinin göndərilməsi
- Rəqib ayrıldıqda bildiriş

## Vacib qeyd
Bu, serverin ilk işlək skeletidir. Mövcud HTML oyununun müştəri kodu hələ bu serverə qoşulmayıb. Hazırkı serverdə hərəkətlərin sinxronlaşdırılması var, amma top fizikası, qolun server tərəfindən təsdiqi, anti-cheat, hesab sistemi və oyun nəticələrinin bazada saxlanması növbəti mərhələdə əlavə olunmalıdır. Serveri internetdə yerləşdirmək də lazımdır.

## Lokal başlatmaq
Node.js 20 və ya daha yeni versiya quraşdır:
```bash
npm install
npm start
```
Sonra brauzerdə `http://localhost:3000/health` aç. `{"ok":true,...}` cavabı serverin işlədiyini göstərir.

## Hostinqə yerləşdirmək
VPS-də Node.js 20 quraşdır, bu qovluğu serverə köçür, `npm install` və `npm start` işə sal. Hostinq platforması `PORT` mühit dəyişənini verirsə, server onu avtomatik istifadə edir. İstehsal mühitində `ALLOWED_ORIGIN` dəyişənini oyunun domeninə uyğun məhdudlaşdır.

## Əsas Socket.IO hadisələri
- Client -> server: `match:quick`, `room:create`, `room:join`, `player:input`, `match:leave`
- Server -> client: `server:ready`, `match:joined`, `room:created`, `match:waiting`, `match:started`, `match:state`, `match:finished`, `match:opponent-left`, `match:error`
