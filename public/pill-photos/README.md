# Medicine photos (optional)

The guide shows an **illustrative drawing** for every medicine. You can replace
it with a real photo:

1. Take a clear photo of the tablet / strip yourself (plain background, good light).
   Only use photos you own or have written permission to publish — do **not**
   copy product images from e-pharmacy websites.
2. Save it here as `<drug-id>.jpg` (or `.png` / `.webp`), using the `id` from
   `data/indian_drugs.json`, e.g. `dolo-650.jpg`.
3. Run `npm run photos:index` and commit both the image and `manifest.json`.

Patients can also add a photo of their own strip inside the guide; that photo
never leaves their device.
