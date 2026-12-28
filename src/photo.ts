const LONGEST_SIDE = 1280
const WANTED_BYTES = 300_000

/**
 * Makes a phone photo small enough to load on mobile data. Drawing it again
 * also drops the hidden details, such as where it was taken.
 */
export async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  for (const quality of [0.72, 0.5, 0.3]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && (blob.size <= WANTED_BYTES || quality === 0.3)) return blob
  }
  throw new Error('This browser cannot save photos')
}
