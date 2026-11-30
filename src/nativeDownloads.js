export function isNativeApp() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
}

export async function shareNativeFile(base64, filename) {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'), import('@capacitor/share'),
  ]);
  const { uri } = await Filesystem.writeFile({ path: `exports/${Date.now()}-${filename}`, data: base64, directory: Directory.Cache, recursive: true });
  await Share.share({ title: filename, files: [uri] });
}
