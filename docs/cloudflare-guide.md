# Cloudflare in Front of InfinityFree Guide

Putting Cloudflare's free plan in front of InfinityFree reduces origin hits, absorbs traffic spikes, provides free edge SSL, and caches static assets globally.

---

## 1. DNS & Proxy Setup
1. Add `shivamexplains.com` to Cloudflare (Free plan).
2. Create DNS records pointing to your InfinityFree origin IP (or CNAME target shown in InfinityFree Client Area) with **Proxied (Orange Cloud)** enabled for `@` and `www`.

---

## 2. SSL/TLS Mode (Avoid `ERR_TOO_MANY_REDIRECTS`)
- InfinityFree `.htaccess` forces HTTPS (`RewriteCond %{HTTPS} off`).
- **Trap:** If Cloudflare SSL/TLS is set to **Flexible**, Cloudflare talks to InfinityFree over HTTP (`port 80`), InfinityFree responds with `301 https://...`, and Cloudflare loops infinitely!
- **Fix:**
  1. Install a valid origin SSL cert on InfinityFree (either InfinityFree's Free SSL or a **Cloudflare Origin CA Certificate** installed in InfinityFree's SSL panel) and set Cloudflare **SSL/TLS -> Overview** to **Full (Strict)** *(preferred)* or **Full**.
  2. Only if you cannot install an origin SSL cert on InfinityFree, disable the `HTTPS off` rewrite rule in `.htaccess` and use Cloudflare **"Always Use HTTPS"** instead.

---

## 3. Caching Rules for `/data/*.json` & HTML
1. In Cloudflare -> **Caching -> Cache Rules**, create a rule to cache `/data/*.json` and `/assets/*` at the edge:
   - Match: `URI Path starts with /data/` -> **Eligible for cache**, Edge TTL `1 hour`, Browser TTL `5 minutes`.
   - Keep HTML (`/` and chapter notes) on short edge TTL or `Bypass` unless you purge on every deploy.
2. **Purge on Deploy:** Configure `CF_ZONE_ID` and `CF_API_TOKEN` (Zone:Cache Purge permission) in GitHub Secrets so `.github/workflows/deploy-production.yml` automatically purges cached JSON/HTML immediately after FTP upload.

---

## 4. Bot Fight Mode & InfinityFree Anti-Bot Note
- Keep Cloudflare **Super Bot Fight Mode** conservative so Googlebot, Bingbot, and mobile browsers aren't challenged on note pages.
- Remember InfinityFree's origin server has its own browser JS/cookie check (`?i=1`), which is why **only** same-origin browser fetches work against InfinityFree origins—moving to Cloudflare Pages later eliminates that completely.
