// Menambahkan izin kamera, lokasi, sidik jari & pasang APK pembaruan ke AndroidManifest.xml (aman dijalankan berulang).
// Dipanggil otomatis oleh `npm run android:sync` dan oleh workflow GitHub Actions.
import fs from 'node:fs';

const file = 'android/app/src/main/AndroidManifest.xml';
if (!fs.existsSync(file)) {
  console.log('android/ belum ada — jalankan `npx cap add android` dulu.');
  process.exit(0);
}
let xml = fs.readFileSync(file, 'utf8');
const lines = [
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
  '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
  '<uses-permission android:name="android.permission.USE_BIOMETRIC" />',
  '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />', // pasang APK pembaruan
  '<uses-feature android:name="android.hardware.camera" android:required="false" />',
];
const missing = lines.filter((l) => !xml.includes(l.match(/android:name="([^"]+)"/)[1]));
if (missing.length) {
  xml = xml.replace('</manifest>', `    ${missing.join('\n    ')}\n</manifest>`);
  fs.writeFileSync(file, xml);
  console.log('Izin ditambahkan:', missing.length);
} else {
  console.log('Izin sudah lengkap.');
}
