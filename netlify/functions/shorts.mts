// /api/shorts: the latest Shorts from @runway24live, from YouTube's public channel feed (no key needed).
// Cached for an hour, so the home page's Shorts row and "latest Short" card update themselves.
const CHANNEL = "UC1mpOxo--fVlgd5CoUUJIYw"

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")

export default async () => {
  let shorts: { id: string; title: string; published: string }[] = []
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`, { signal: AbortSignal.timeout(8000) })
    if (r.ok) {
      const xml = await r.text()
      shorts = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
        id: (e.match(/<yt:videoId>([^<]+)</) || [])[1] || "",
        title: decode((e.match(/<title>([^<]*)</) || [])[1] || ""),
        published: (e.match(/<published>([^<]+)</) || [])[1] || "",
      })).filter((v) => v.id).slice(0, 8)
    }
  } catch (e) {
    console.error("youtube feed failed:", e)
  }
  return new Response(JSON.stringify({ shorts }), {
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=600",
      "netlify-cdn-cache-control": shorts.length ? "public, durable, s-maxage=3600" : "public, s-maxage=120",
    },
  })
}

export const config = { path: "/api/shorts" }
