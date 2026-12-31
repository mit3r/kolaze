import type { PhotoAsset } from '../types'

let idCounter = 1

export function loadImageFile(file: File): Promise<PhotoAsset> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      resolve({
        id: `photo-${Date.now()}-${idCounter++}`,
        name: file.name,
        url,
        width: img.naturalWidth,
        height: img.naturalHeight,
        image: img,
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`Nie udało się wczytać pliku: ${file.name}`))
    }
    img.src = url
  })
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file.name)
}
