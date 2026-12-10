// Menambahkan komponen native "ApkInstaller" ke proyek Android hasil `npx cap add android`:
// membuka pemasang paket Android untuk berkas APK pembaruan yang sudah diunduh aplikasi.
// Aman dijalankan berulang. Dipanggil oleh `npm run android:sync` dan workflow GitHub Actions,
// sesudah `npx cap add android` dan sebelum build.
import fs from 'node:fs';
import path from 'node:path';

const manifest = 'android/app/src/main/AndroidManifest.xml';
if (!fs.existsSync(manifest)) {
  console.log('android/ belum ada — jalankan `npx cap add android` dulu.');
  process.exit(0);
}

const cfg = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
const appId = cfg.appId;
if (!/^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(appId || '')) throw new Error('appId di capacitor.config.json tidak valid');

const dir = path.join('android/app/src/main/java', ...appId.split('.'));
fs.mkdirSync(dir, { recursive: true });

const plugin = `package ${appId};

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/** Membuka pemasang Android untuk APK pembaruan (berkas ada di cache aplikasi). */
@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

    @PluginMethod
    public void install(PluginCall call) {
        String path = call.getString("path");
        if (path == null || path.isEmpty()) {
            call.reject("Path APK kosong", "PATH_KOSONG");
            return;
        }
        File apk = new File(path);
        if (!apk.exists()) {
            call.reject("Berkas APK tidak ditemukan", "BERKAS_TIDAK_ADA");
            return;
        }
        Context ctx = getContext();
        try {
            // Android 8+: aplikasi harus diizinkan memasang paket ("Install unknown apps").
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
                Intent izin = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
                izin.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(izin);
                call.reject("Izin memasang aplikasi belum diberikan", "IZIN_PASANG");
                return;
            }
            // Memakai FileProvider bawaan Capacitor (\${applicationId}.fileprovider, mencakup folder cache).
            Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
            Intent pasang = new Intent(Intent.ACTION_VIEW);
            pasang.setDataAndType(uri, "application/vnd.android.package-archive");
            pasang.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(pasang);
            call.resolve();
        } catch (Exception e) {
            call.reject("Gagal membuka pemasang: " + e.getMessage(), "GAGAL_PASANG");
        }
    }
}
`;
fs.writeFileSync(path.join(dir, 'ApkInstallerPlugin.java'), plugin);

const activity = `package ${appId};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkInstallerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
const activityFile = path.join(dir, 'MainActivity.java');
const lama = fs.existsSync(activityFile) ? fs.readFileSync(activityFile, 'utf8') : '';
// MainActivity bawaan Capacitor kosong; jangan menimpa bila sudah dimodifikasi pihak lain.
if (!lama || (!lama.includes('ApkInstallerPlugin') && /class\s+MainActivity\s+extends\s+BridgeActivity\s*\{\s*\}/.test(lama))) {
  fs.writeFileSync(activityFile, activity);
  console.log('MainActivity: ApkInstallerPlugin didaftarkan.');
} else if (lama.includes('ApkInstallerPlugin')) {
  console.log('MainActivity: sudah terdaftar.');
} else {
  throw new Error('MainActivity.java sudah dimodifikasi; daftarkan registerPlugin(ApkInstallerPlugin.class) secara manual.');
}

// Pastikan FileProvider bawaan Capacitor ada dan mencakup folder cache.
const xml = fs.readFileSync(manifest, 'utf8');
if (!xml.includes('.fileprovider')) throw new Error('FileProvider bawaan Capacitor tidak ditemukan di AndroidManifest.xml');
const paths = 'android/app/src/main/res/xml/file_paths.xml';
if (fs.existsSync(paths) && !fs.readFileSync(paths, 'utf8').includes('cache-path')) {
  throw new Error('file_paths.xml tidak memuat <cache-path>; tambahkan <cache-path name="cache" path="." />');
}
console.log('ApkInstaller siap.');
