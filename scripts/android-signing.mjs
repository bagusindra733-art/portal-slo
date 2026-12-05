import fs from 'node:fs';

const appDirectory = 'android/app';
const keystorePath = `${appDirectory}/release-key.jks`;
const gradlePath = `${appDirectory}/build.gradle`;

const requiredSecrets = [
  'ANDROID_KEYSTORE_BASE64',
  'ANDROID_KEYSTORE_PASSWORD',
  'ANDROID_KEY_ALIAS',
  'ANDROID_KEY_PASSWORD',
];
const missingSecrets = requiredSecrets.filter((name) => !process.env[name]);

if (missingSecrets.length > 0) {
  throw new Error(`GitHub Actions secrets belum lengkap: ${missingSecrets.join(', ')}`);
}
if (!fs.existsSync(gradlePath)) {
  throw new Error(`Berkas Gradle tidak ditemukan: ${gradlePath}`);
}

const keystore = Buffer.from(process.env.ANDROID_KEYSTORE_BASE64, 'base64');
if (keystore.length === 0) {
  throw new Error('ANDROID_KEYSTORE_BASE64 bukan keystore yang valid');
}
fs.writeFileSync(keystorePath, keystore, { mode: 0o600 });

let gradle = fs.readFileSync(gradlePath, 'utf8');
const androidStart = /android\s*\{/;
const releaseBuildType = /buildTypes\s*\{\s*release\s*\{/;

if (!androidStart.test(gradle) || !releaseBuildType.test(gradle)) {
  throw new Error('Struktur android/buildTypes.release tidak ditemukan dalam build.gradle');
}
if (/signingConfig\s+signingConfigs\.release/.test(gradle)) {
  throw new Error('Signing release sudah dikonfigurasi dalam build.gradle');
}

gradle = gradle.replace(
  androidStart,
  `$&\n    signingConfigs {\n        release {\n            storeFile file('release-key.jks')\n            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')\n            keyAlias System.getenv('ANDROID_KEY_ALIAS')\n            keyPassword System.getenv('ANDROID_KEY_PASSWORD')\n        }\n    }`,
);
gradle = gradle.replace(
  releaseBuildType,
  `$&\n            signingConfig signingConfigs.release`,
);

fs.writeFileSync(gradlePath, gradle, 'utf8');
console.log('Signing APK release berhasil dikonfigurasi.');
