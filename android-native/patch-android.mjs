import fs from 'node:fs';
import path from 'node:path';

const appId = (process.env.CAPACITOR_APP_ID || 'com.supremetalented.spiritualhome').trim();
const packagePath = appId.split('.').join('/');
const javaRoot = path.resolve('android/app/src/main/java', packagePath);

if (!fs.existsSync(javaRoot)) {
  throw new Error(`Expected Android package directory not found: ${javaRoot}`);
}

// 1. Copy AppUpdaterPlugin.java with matching package name
const pluginSource = fs.readFileSync(path.resolve('android-native/AppUpdaterPlugin.java'), 'utf8');
const pluginContent = pluginSource.replace('__PACKAGE_NAME__', appId);
fs.writeFileSync(path.join(javaRoot, 'AppUpdaterPlugin.java'), pluginContent, 'utf8');

// 2. Register AppUpdaterPlugin inside MainActivity.java
const mainActivityPath = path.join(javaRoot, 'MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  let mainJava = fs.readFileSync(mainActivityPath, 'utf8');
  if (!mainJava.includes('import android.os.Bundle;')) {
    mainJava = mainJava.replace(
      'import com.getcapacitor.BridgeActivity;',
      'import android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;'
    );
  }
  if (!mainJava.includes('AppUpdaterPlugin.class')) {
    mainJava = mainJava.replace(
      'public class MainActivity extends BridgeActivity {}',
      `public class MainActivity extends BridgeActivity {\n  @Override\n  public void onCreate(Bundle savedInstanceState) {\n    registerPlugin(AppUpdaterPlugin.class);\n    super.onCreate(savedInstanceState);\n  }\n}`
    );
    if (!mainJava.includes('AppUpdaterPlugin.class')) {
      mainJava = mainJava.replace(
        /public class MainActivity extends BridgeActivity\s*\{/,
        `public class MainActivity extends BridgeActivity {\n  @Override\n  public void onCreate(Bundle savedInstanceState) {\n    registerPlugin(AppUpdaterPlugin.class);\n    super.onCreate(savedInstanceState);\n  }`
      );
    }
  }
  fs.writeFileSync(mainActivityPath, mainJava, 'utf8');
}

// 3. Add REQUEST_INSTALL_PACKAGES permission to AndroidManifest.xml
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const installPerm = '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />';
  if (!manifest.includes('REQUEST_INSTALL_PACKAGES')) {
    manifest = manifest.replace('<application', `${installPerm}\n    <application`);
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// 4. Ensure FileProvider file_paths.xml covers external-files-path for downloaded APKs
const filePathsPath = path.resolve('android/app/src/main/res/xml/file_paths.xml');
if (fs.existsSync(filePathsPath)) {
  let pathsXml = fs.readFileSync(filePathsPath, 'utf8');
  if (!pathsXml.includes('external-files-path')) {
    pathsXml = pathsXml.replace(
      '</paths>',
      '    <external-files-path name="app_updates" path="." />\n</paths>'
    );
    fs.writeFileSync(filePathsPath, pathsXml, 'utf8');
  }
}

console.log(`Patched Capacitor Android project (${appId}) with native AppUpdaterPlugin.`);
