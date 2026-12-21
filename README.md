# 4kpicsgpt
# SHREYAS — Cloudflare Pages Direct Upload (No R2)

This version does not use R2 and does not ask you to add payment details for R2. It uses:
- Cloudflare Pages for the website and Worker.
- D1 (`DB`) for photo details and HTTPS image URLs.
- An external image host for the actual image files.

## Important limitation
The admin panel does not upload image files to Cloudflare. First upload each photo to an image host that provides a stable, publicly accessible HTTPS image URL. Then paste that URL into `/admin/`. Do not use temporary/private links. If the image host deletes or blocks the image, it will disappear from this portfolio.

## Setup
1. Deploy the ZIP to your existing Cloudflare Pages Direct Upload project. Keep `_worker.js` at the ZIP root.
2. Create a D1 database, or use the D1 database you already created.
3. In the D1 Console, execute all SQL in `schema.sql`.
   - If you previously ran the old R2 schema, use this migration instead:
     `ALTER TABLE photos ADD COLUMN image_url TEXT NOT NULL DEFAULT '';`
     `ALTER TABLE photos DROP COLUMN object_key;`
     Then execute the index statement from schema.sql if needed.
   - If the old table has a `featured` column already, do not add it again.
   - If unsure, create a fresh D1 database and execute schema.sql there.
4. In Pages → Settings → Bindings, add D1:
   - Variable name: `DB`
   - Database: select your D1 database
   - No R2 binding is needed.
5. In Pages → Settings → Variables and Secrets, add encrypted Production secrets:
   - `ADMIN_PASSWORD`: unique password (at least 16 characters)
   - `SESSION_SECRET`: a different random secret (at least 32 characters)
6. Save and redeploy the latest deployment after bindings and secrets are configured.
7. Visit `/admin/`, sign in, paste an image URL, fill in details and add it.

## Admin capabilities
- Add image URL and metadata.
- Publish or hide a photo.
- Feature or unfeature a photo for the homepage.
- Edit photo details and image URL.
- Remove a photo from the portfolio (does not delete the file from the external image host).

## Security and image hosting
Only HTTPS image URLs are accepted. Use images you own or have permission to publish. Avoid URLs requiring login, expiring signed URLs, or links to a webpage rather than the actual image file.
