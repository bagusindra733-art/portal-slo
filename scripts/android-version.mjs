import fs from 'node:fs';

const metadataPath = 'public/app-version.json';
const gradlePath = 'android/app/build.gradle';

if (!fs.existsSync(metadataPath)) {
  throw new Error(`Metadata versi tidak ditemukan: ${metadataPath}`);
}
if (!fs.existsSync(gradlePath)) {
  throw new Error(`Berkas Gradle tidak ditemukan: ${gradlePath}`);
}

const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
const versionCode = Number(metadata.versionCode);
const versionName = String(metadata.versionName || '').trim();

if (!Number.isInteger(versionCode) || versionCode < 1) {
  throw new Error('app-version.json versionCode harus berupa integer positif');
}
if (!versionName) {
  throw new Error('app-version.json versionName wajib diisi');
}

let gradle = fs.readFileSync(gradlePath, 'utf8');
gradle = gradle.replace(/(\bversionCode\s+)["']?[^"' \n]+/, `$1${versionCode}`);
gradle = gradle.replace(/(\bversionName\s+)["'][^"']*["']/, `$1"${versionName}"`);
fs.writeFileSync(gradlePath, gradle, 'utf8');

console.log(`Android version disetel ke ${versionName} (versionCode ${versionCode})`);
