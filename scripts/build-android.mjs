import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

// Build: npm run android:apk (JDK 21, Android SDK 36).
// The optional portable toolchain lives under tmp/android-toolchain.
// Back up .android-signing privately: the same key is required for Android updates.
// The web deployment serves public/downloads/qualite-production.apk after rebuilding.
const root = resolve(import.meta.dirname, '..');
process.chdir(root);
const windows = process.platform === 'win32';
const javaDir = resolve('tmp/android-toolchain/java');
const localJdk = existsSync(javaDir) && readdirSync(javaDir).find((name) => name.startsWith('jdk-'));
const javaHome = process.env.JAVA_HOME || (localJdk && join(javaDir, localJdk));
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || resolve('tmp/android-toolchain/sdk');
if (!javaHome || !existsSync(join(sdk, 'platforms/android-36'))) {
  throw new Error('JDK 21 et Android SDK 36 requis : définir JAVA_HOME et ANDROID_HOME, ou utiliser tmp/android-toolchain.');
}
const env = { ...process.env, JAVA_HOME: javaHome, ANDROID_HOME: sdk, GRADLE_USER_HOME: process.env.GRADLE_USER_HOME || resolve('tmp/g') };
function run(command, args, cwd = root) {
  const batch = windows && command.endsWith('.bat');
  const result = spawnSync(batch ? `"${command}"` : command, args, { cwd, env, stdio: 'inherit', shell: batch });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Échec de ${command}`);
}
const privateDir = resolve('.android-signing');
mkdirSync(privateDir, { recursive: true });
const credentialsPath = join(privateDir, 'signing.json');
const keystore = join(privateDir, 'quality-production.jks');
if (!existsSync(credentialsPath)) writeFileSync(credentialsPath, JSON.stringify({ password: randomBytes(32).toString('hex') }), { mode: 0o600 });
const { password } = JSON.parse(readFileSync(credentialsPath, 'utf8'));
env.ANDROID_KEYSTORE_PASSWORD = password;
env.ANDROID_KEYSTORE_PATH = keystore;
if (!existsSync(keystore)) {
  run(join(javaHome, 'bin', windows ? 'keytool.exe' : 'keytool'), ['-genkeypair', '-keystore', keystore, '-storepass:env', 'ANDROID_KEYSTORE_PASSWORD', '-keypass:env', 'ANDROID_KEYSTORE_PASSWORD', '-alias', 'quality-production', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000', '-dname', 'CN=Qualite Production, O=Qualite Production', '-noprompt']);
}
run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--configLoader', 'native']);
run(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'sync', 'android']);
// Exclude previous downloadable packages from the assets bundled inside the APK.
const generatedDownloads = resolve('android/app/src/main/assets/public/downloads');
if (!generatedDownloads.startsWith(resolve('android/app/src/main/assets/public') + '\\') && !generatedDownloads.startsWith(resolve('android/app/src/main/assets/public') + '/')) throw new Error('Invalid generated path');
rmSync(generatedDownloads, { recursive: true, force: true });
writeFileSync(resolve('android/local.properties'), `sdk.dir=${sdk.replaceAll('\\', '/') }\n`);
const portableGradle = resolve('tmp/android-toolchain/gradle/gradle-9.1.0/bin', windows ? 'gradle.bat' : 'gradle');
run(existsSync(portableGradle) ? portableGradle : resolve('android', windows ? 'gradlew.bat' : 'gradlew'), ['--no-daemon', ':app:assembleRelease'], resolve('android'));
const apk = resolve('android/app/build/outputs/apk/release/app-release.apk');
mkdirSync(resolve('public/downloads'), { recursive: true });
mkdirSync(resolve('dist/downloads'), { recursive: true });
cpSync(apk, resolve('public/downloads/qualite-production.apk'));
cpSync(apk, resolve('dist/downloads/qualite-production.apk'));
console.log('APK signé : public/downloads/qualite-production.apk');
