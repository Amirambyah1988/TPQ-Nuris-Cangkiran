export async function compressImageFile(
  file: File,
  maxWidth = 720,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const renderAt = (targetMax: number, q: number): string | null => {
          const ratio = Math.min(1, targetMax / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * ratio));
          const height = Math.max(1, Math.round(img.height * ratio));

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          return canvas.toDataURL('image/jpeg', q);
        };

        const attempts: [number, number][] = [
          [maxWidth, quality],
          [maxWidth, 0.55],
          [Math.min(maxWidth, 560), 0.5],
          [420, 0.45],
        ];

        for (const [w, q] of attempts) {
          const candidate = renderAt(w, q);
          if (!candidate) {
            reject(new Error('Gagal memproses kanvas gambar.'));
            return;
          }
          if (candidate.length <= 330000) {
            resolve(candidate);
            return;
          }
        }

        reject(
          new Error(
            'Ukuran gambar terlalu besar setelah dikompresi. Gunakan foto yang lebih kecil.'
          )
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
