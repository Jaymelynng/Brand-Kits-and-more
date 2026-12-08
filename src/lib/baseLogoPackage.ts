import type { BrandPresentation } from './brandExamples';
import { fetchAssetFile } from './assetFiles';

export async function loadBaseLogoFiles(pkg: NonNullable<BrandPresentation['baseLogoPackage']>, index?: number) {
  const files = index === undefined ? pkg.files : [pkg.files[index]];
  return Promise.all(files.map(async file => {
    const blob = await fetchAssetFile(file.url, file.filename);
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
    if (blob.size !== file.bytes || hash !== file.sha256) throw new Error(`${file.label} could not be verified. Please refresh and try again.`);
    return { ...file, blob };
  }));
}
