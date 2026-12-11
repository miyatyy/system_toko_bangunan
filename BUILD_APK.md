# Panduan Membuat File Android `.apk` (Kasir Bangunan)

Proyek ini sudah dikonfigurasi dengan **Capacitor** (`com.tokobangunan.pos` / **Kasir Bangunan**). Folder proyek Android berada di direktori `android/`.

---

## Prasyarat
1. **Node.js** (v18+)
2. **Android Studio** (termasuk Android SDK & JDK 17+)

---

## Langkah 1: Build Aplikasi Web & Sinkronkan ke Android
Setiap kali Anda mengubah kode React/UI, jalankan perintah ini agar folder `dist/` terbaru masuk ke proyek Android:

```bash
npm run build
npx cap sync android
```

---

## Langkah 2: Buka di Android Studio & Generate `.apk`

### Cara A: Menggunakan Android Studio (Paling Mudah)
1. Buka proyek Android dengan perintah:
   ```bash
   npx cap open android
   ```
2. Tunggu **Gradle Sync** selesai di Android Studio.
3. Untuk membuat **APK Debug** (langsung bisa di-install ke HP untuk tes):
   - Pilih menu **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
   - Setelah selesai, klik **locate** pada notifikasi, atau ambil file di:
     `android/app/build/outputs/apk/debug/app-debug.apk`
4. Untuk membuat **APK Release** (siap distribusi/Play Store):
   - Pilih menu **Build > Generate Signed Bundle / APK...**
   - Pilih **APK** > **Next**.
   - Buat atau pilih **Keystore** (`Create new...` jika baru pertama kali).
   - Pilih build variant **release** lalu klik **Create**.
   - File hasil build ada di: `android/app/build/outputs/apk/release/app-release.apk`

### Cara B: Menggunakan Command Line (Gradle)
Jika JDK & Android SDK sudah terpasang di `PATH`:

```bash
cd android
./gradlew assembleDebug
```
*(Di Windows PowerShell gunakan `.\gradlew.bat assembleDebug`)*

File APK akan tersedia di `android/app/build/outputs/apk/debug/app-debug.apk`.
